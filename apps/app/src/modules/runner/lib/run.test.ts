import { beforeEach, expect, mock, test } from 'bun:test'

import { QueryClient } from '@tanstack/react-query'
import { Effect, ManagedRuntime } from 'effect'

const queryClient = new QueryClient()
const toasts: string[] = []
let runOne: () => Effect.Effect<unknown[], Error> = () => Effect.succeed([])
let params: () => Effect.Effect<object, Error> = () =>
  Effect.succeed({ connectionString: 'postgres://x', dialect: 'postgres' })

mock.module('~/lib/query-client', () => ({ queryClient }))
const capture = mock()
mock.module('~/lib/posthog', () => ({ posthog: { capture } }))
mock.module('sonner', () => ({
  toast: {
    info: (message: string) => toasts.push(message),
    warning: (message: string) => toasts.push(message),
  },
}))
mock.module('~/core/connection/refresh-after-run', () => ({
  refreshAfterRun: () => {},
}))
mock.module('~/core/connection/stores', () => ({
  getConnectionResourceStore: () => ({
    get: () => ({ tabs: [{ id: 't1' }] }),
    subscribe: () => () => {},
  }),
}))
mock.module('~/core/runtime/query', () => ({
  connectionResourceToQueryParams: () => params(),
}))
mock.module('~/core/runtime/machine/pairing', () => ({
  getConnectionRunsOn: () => null,
}))
mock.module('~/core/runtime/language', () => ({
  getQueryLanguage: () => ({ unwrapTransaction: () => null }),
}))
mock.module('./history', () => ({ runHistory: { add: () => {} } }))
mock.module('./transaction', () => ({
  runnerTransaction: {
    close: () => Effect.void,
    run: () => runOne(),
    state: () => ({ get: () => null }),
  },
}))

const { RunnerRuns } = await import('./runs')
const { runnerResultsOptions, runStatements, stopRun } = await import('./run')

const runtime = ManagedRuntime.make(RunnerRuns.layer)
const tab = { resourceId: 'r1', tabId: 't1' }
const statement = { end: 8, source: 'select 1', start: 0, text: 'select 1' }
const connectionResource = { connectionId: 'c1', id: 'r1', name: 'db' } as never
// WARN: The query and device-key services runStatements needs are mocked out above.
const start = (statements: (typeof statement)[]) =>
  runtime.runPromise(
    runStatements({ connectionResource, statements, tabId: 't1' }) as never
  )
const data = () => queryClient.getQueryData(runnerResultsOptions(tab).queryKey)

beforeEach(() => capture.mockClear())

test('a run whose connection is missing publishes its end', async () => {
  params = () => Effect.fail(new Error('Connection not found'))
  await start([statement])
  await Bun.sleep(20)
  expect(data()?.running).toBe(false)
  expect(data()?.results[0]?.error).toEqual({
    kind: 'connection',
    message: 'Connection not found',
  })
  expect(capture).toHaveBeenLastCalledWith(
    'query_run',
    expect.objectContaining({ failed: true, success: false })
  )
})

test('a statement that answers publishes its result', async () => {
  params = () =>
    Effect.succeed({ connectionString: 'postgres://x', dialect: 'postgres' })
  runOne = () => Effect.as(Effect.sleep(5), [])
  await start([statement])
  await Bun.sleep(30)
  expect(data()?.running).toBe(false)
  expect(data()?.results[0]?.pending).toBe(false)
  expect(data()?.results[0]?.stopped).toBe(false)
})

test('Stop interrupts the statement and marks it stopped', async () => {
  let interrupted = false
  runOne = () =>
    Effect.never.pipe(
      Effect.onInterrupt(() => Effect.sync(() => (interrupted = true)))
    )
  toasts.length = 0
  await start([statement, statement])
  await Bun.sleep(10)
  expect(data()?.running).toBe(true)
  await runtime.runPromise(stopRun(tab))
  expect(interrupted).toBe(true)
  expect(data()?.running).toBe(false)
  expect(data()?.results.map((result) => result.stopped)).toEqual([true, true])
  expect(toasts).toEqual(['Run stopped'])
})

test('Stop right after Start publishes the end', async () => {
  runOne = () => Effect.never
  await start([statement])
  await runtime.runPromise(stopRun(tab))
  expect(data()?.running).toBe(false)
  expect(data()?.results[0]?.pending).toBe(false)
  expect(data()?.results[0]?.stopped).toBe(true)
  expect(capture).toHaveBeenLastCalledWith(
    'query_run',
    expect.objectContaining({ failed: false, stopped: true, success: false })
  )
})

test('a new run replaces a running one without the old one publishing', async () => {
  runOne = () => Effect.never
  await start([statement])
  await Bun.sleep(10)
  const first = data()?.id
  runOne = () => Effect.as(Effect.sleep(5), [])
  toasts.length = 0
  await start([statement])
  await Bun.sleep(30)
  expect(data()?.id).not.toBe(first)
  expect(data()?.running).toBe(false)
  expect(toasts).toEqual([])
})
