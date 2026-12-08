import { expect, mock, test } from 'bun:test'

import { InternalError, Unauthorized } from '@tamery/shared/errors/http'
import { Effect, Layer, ManagedRuntime, Stream } from 'effect'

const captureException = mock()
mock.module('./database', () => ({ database: {} }))
mock.module('../analytics/posthog', () => ({ posthog: { captureException } }))
mock.module('../runtime/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))
Object.assign(globalThis, { window: globalThis })
Object.defineProperty(globalThis.navigator, 'onLine', {
  configurable: true,
  get: () => true,
})

const { syncCollectionOptions } = await import('./sync')

interface Row {
  id: string
  updatedAt: Date
}

const row = (id: string): Row => ({ id, updatedAt: new Date(1) })

const start = (options: ReturnType<typeof syncCollectionOptions<Row>>) => {
  const writes: string[] = []
  const cleanup = options.sync.sync({
    begin: () => writes.push('begin'),
    collection: {
      _state: { syncedData: new Map() },
      toArrayWhenReady: () => Promise.resolve([]),
    },
    commit: () => writes.push('commit'),
    markReady: () => writes.push('ready'),
    truncate: () => null,
    write: (message: { type: string; value?: Row; key?: string }) =>
      writes.push(`${message.type}:${message.value?.id ?? message.key}`),
  } as never)
  return { cleanup: cleanup as () => void, writes }
}

test('events wait for the catch-up, then land in order', async () => {
  const options = syncCollectionOptions<Row>({
    events: Stream.make({ type: 'insert' as const, value: row('event') }).pipe(
      Stream.concat(Stream.never)
    ),
    getKey: (item) => item.id,
    id: 'rows',
    sync: () =>
      Effect.succeed([
        { type: 'update' as const, value: row('caught-up') },
      ]).pipe(Effect.delay('20 millis')),
  })
  const { cleanup, writes } = start(options)
  await options.utils.whenSynced()
  expect(writes).toEqual([
    'ready',
    'begin',
    'update:caught-up',
    'commit',
    'begin',
    'update:event',
    'commit',
  ])
  cleanup()
})

test('a failed attempt retries after 2 seconds, an unauthorized one never', async () => {
  let failing = 0
  let unauthorized = 0
  const failingOptions = syncCollectionOptions<Row>({
    events: Stream.never,
    getKey: (item) => item.id,
    id: 'failing',
    sync: () =>
      Effect.suspend(() => {
        failing += 1
        return Effect.fail(new InternalError())
      }),
  })
  const unauthorizedOptions = syncCollectionOptions<Row>({
    events: Stream.never,
    getKey: (item) => item.id,
    id: 'unauthorized',
    sync: () =>
      Effect.suspend(() => {
        unauthorized += 1
        return Effect.fail(new Unauthorized())
      }),
  })
  const failingSync = start(failingOptions)
  const unauthorizedSync = start(unauthorizedOptions)
  await Bun.sleep(1800)
  expect([failing, unauthorized]).toEqual([1, 1])
  await Bun.sleep(400)
  expect([failing, unauthorized]).toEqual([2, 1])
  expect(captureException).toHaveBeenCalledTimes(2)
  failingSync.cleanup()
  unauthorizedSync.cleanup()
}, 10_000)

test('awaitChange settles once the version syncs, or at once when it already has', async () => {
  const options = syncCollectionOptions<Row>({
    events: Stream.never,
    getKey: (item) => item.id,
    id: 'awaited',
    sync: () =>
      Effect.succeed([{ type: 'update' as const, value: row('late') }]).pipe(
        Effect.delay('50 millis')
      ),
  })
  const waiting = Effect.runPromise(
    options.utils.awaitChange('late', new Date(1))
  )
  const { cleanup } = start(options)
  await waiting
  await Effect.runPromise(options.utils.awaitChange('late', new Date(1)))
  cleanup()
})
