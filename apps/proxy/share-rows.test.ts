import { expect, test } from 'bun:test'

import { Executors } from '@tamery/connection/dialects'
import { Executor } from '@tamery/connection/queries/executor'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { Effect, Fiber, Latch, Layer, ManagedRuntime } from 'effect'

import { ShareRows } from '~/share-rows'

const share = {
  id: 'share',
  refresh: ShareRefresh.Live,
  updatedAt: new Date(0),
}
const read = {
  connectionString: 'postgres://8.8.8.8/test',
  dialect: Dialect.Postgres,
  limit: 10,
  offset: 0,
  view: {
    columnTypes: [],
    columns: [{ id: 'id', kind: 'number' as const, type: 'integer' }],
    filters: [],
    orderBy: {},
    schema: 'public',
    table: 'items',
  },
}

const shareRows = (execute: () => Effect.Effect<unknown, Error>) => {
  let fills = 0
  const started = Latch.makeUnsafe()
  const stopped = Latch.makeUnsafe()
  const runtime = ManagedRuntime.make(
    ShareRows.layer.pipe(
      Layer.provide(
        Layer.succeed(Executors, {
          get: () =>
            Layer.succeed(Executor, {
              execute: () =>
                Effect.sync(() => {
                  fills += 1
                }).pipe(
                  Effect.andThen(started.open),
                  Effect.andThen(execute()),
                  Effect.onInterrupt(() => stopped.open)
                ),
            } as unknown as Executor['Service']),
        } as unknown as Executors['Service'])
      )
    )
  )
  return { fills: () => fills, runtime, started, stopped }
}

const viewers = Effect.fn(function* viewers(started: Latch.Latch) {
  const rows = yield* ShareRows
  const first = yield* Effect.forkChild(rows.readCached(share, read))
  yield* started.await
  const second = yield* Effect.forkChild(rows.readCached(share, read), {
    startImmediately: true,
  })
  return [first, second] as const
})

test('a viewer who leaves does not fail the page for a viewer still waiting on it', async () => {
  const release = Latch.makeUnsafe()
  const page = shareRows(() =>
    release.await.pipe(Effect.as({ duration: 1, result: [{ rows: [[1]] }] }))
  )

  const rows = await page.runtime.runPromise(
    Effect.gen(function* leaveOne() {
      const [leaving, staying] = yield* viewers(page.started)
      yield* Fiber.interrupt(leaving)
      yield* release.open
      return (yield* Fiber.join(staying)).rows
    })
  )

  expect(rows).toEqual([[1]])
  expect(page.fills()).toBe(1)
})

test('a failed page read fails every viewer waiting on it', async () => {
  const release = Latch.makeUnsafe()
  const page = shareRows(() =>
    release.await.pipe(Effect.andThen(Effect.fail(new Error('down'))))
  )

  const failures = await page.runtime.runPromise(
    Effect.gen(function* failBoth() {
      const fibers = yield* viewers(page.started)
      yield* release.open
      return yield* Effect.all(
        fibers.map((fiber) => Effect.flip(Fiber.join(fiber)))
      )
    })
  )

  expect(failures.map(({ _tag }) => _tag)).toEqual([
    'ShareUnreadable',
    'ShareUnreadable',
  ])
  expect(page.fills()).toBe(1)
})

test('the page read stops once every viewer has left', async () => {
  const page = shareRows(() => Effect.never)

  await page.runtime.runPromise(
    Effect.gen(function* leaveAll() {
      yield* Fiber.interruptAll(yield* viewers(page.started))
      yield* page.stopped.await.pipe(Effect.timeout('1 second'))
    })
  )

  expect(page.fills()).toBe(1)
})
