import { expect, test } from 'bun:test'

import { Executors } from '@tamery/connection/dialects'
import { Executor } from '@tamery/connection/queries/executor'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { Effect, Fiber, Layer } from 'effect'

import { ShareRows } from '~/share-rows'

test('a viewer who leaves does not fail the page for a viewer still waiting on it', async () => {
  let fills = 0
  const executors = Layer.succeed(Executors, {
    get: () =>
      Layer.succeed(Executor, {
        execute: () =>
          Effect.sync(() => {
            fills += 1
          }).pipe(
            Effect.andThen(Effect.sleep('50 millis')),
            Effect.as({ duration: 1, result: [{ rows: [[1]] }] })
          ),
      } as unknown as Executor['Service']),
  } as unknown as Executors['Service'])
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

  const rows = await Effect.runPromise(
    Effect.gen(function* readTwice() {
      const shareRows = yield* ShareRows
      const leaving = yield* Effect.forkChild(shareRows.readCached(share, read))
      yield* Effect.sleep('10 millis')
      const staying = yield* Effect.forkChild(shareRows.readCached(share, read))
      yield* Effect.sleep('10 millis')
      yield* Fiber.interrupt(leaving)
      return (yield* Fiber.join(staying)).rows
    }).pipe(Effect.provide(ShareRows.layer.pipe(Layer.provide(executors))))
  )

  expect(rows).toEqual([[1]])
  expect(fills).toBe(1)
})
