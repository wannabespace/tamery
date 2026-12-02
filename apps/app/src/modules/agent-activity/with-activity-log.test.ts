import { afterEach, expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

mock.module('~/core/collections', () => ({
  getCollections: () => ({ connectionsCollection: { get: () => {} } }),
}))

const { recordRefusal, withActivityLog } = await import('./with-activity-log')

const record = mock(() => Promise.resolve())
const inDesktop = (recorder: () => Promise<void>) =>
  Object.assign(globalThis, {
    window: { electron: { agentActivity: { record: recorder } } },
  })

afterEach(() => {
  record.mockClear()
  Object.assign(globalThis, { window: undefined })
})

test('a log write that fails never fails the tool', async () => {
  inDesktop(() => Promise.reject(new Error('IPC closed')))
  expect(
    await Effect.runPromise(
      withActivityLog(
        'query',
        { connectionId: 'c1', statement: 'select 1' },
        Effect.succeed('rows')
      )
    )
  ).toBe('rows')
})

test('a tool that never reaches a database is not logged', async () => {
  inDesktop(record)
  await Effect.runPromise(
    withActivityLog('web_search', { query: 'pricing' }, Effect.succeed('ok'))
  )
  await Effect.runPromise(recordRefusal('combine', {}, 'refused'))
  expect(record).not.toHaveBeenCalled()
})

test('the web app has no log and runs the tool as is', async () => {
  const run = Effect.succeed('ok')
  expect(withActivityLog('query', { statement: 'select 1' }, run)).toBe(run)
  expect(await Effect.runPromise(recordRefusal('execute', {}, 'no'))).toBe(
    undefined
  )
})

test('a failed tool is logged with its error', async () => {
  inDesktop(record)
  await Effect.runPromiseExit(
    withActivityLog(
      'execute',
      { connectionId: 'c1', statement: 'delete from orders' },
      Effect.fail(new Error('permission denied for table orders'))
    )
  )
  expect(record).toHaveBeenCalledWith(
    expect.objectContaining({
      connection: { id: 'c1', label: null, name: null, type: null },
      error: 'permission denied for table orders',
      statement: 'delete from orders',
      tool: 'execute',
    })
  )
})
