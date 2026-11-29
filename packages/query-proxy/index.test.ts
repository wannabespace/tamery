import { expect, mock, test } from 'bun:test'

import type { WithEffectContext } from '@orpc/effect'
import { call, os } from '@orpc/server'
import type { QueryExecuteResult } from '@tamery/connection/queries'
import { RunningQueries } from '@tamery/connection/queries/cancellation'
import type { Executor } from '@tamery/connection/queries/executor'
import type { QueryServices } from '@tamery/connection/queries/executors'
import { queryRuntime } from '@tamery/connection/queries/executors'
import type { TxHandle } from '@tamery/connection/queries/transactions'
import { Transactions } from '@tamery/connection/queries/transactions'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import { createQueryRouter } from '.'

const noop = Effect.void

const registerTransaction = (handle: TxHandle, ownerId?: string) =>
  queryRuntime.runPromise(
    Effect.andThen(Transactions, (transactions) =>
      transactions.register(Effect.succeed(handle), ownerId)
    )
  )

const transactionQueries = {
  executeTransaction: (
    args: Parameters<(typeof Executor.Service)['executeTransaction']>[0]
  ) =>
    queryRuntime.runPromise(
      Effect.andThen(Transactions, (transactions) =>
        transactions.queries(Dialect.Postgres).executeTransaction(args)
      )
    ),
  rollbackTransaction: (
    args: Parameters<(typeof Executor.Service)['rollbackTransaction']>[0]
  ) =>
    queryRuntime.runPromise(
      Effect.andThen(Transactions, (transactions) =>
        transactions.queries(Dialect.Postgres).rollbackTransaction(args)
      )
    ),
}

const cancellable = (
  {
    cancel,
    connectionString,
    queryId,
  }: {
    cancel: () => Promise<void>
    connectionString: string
    queryId?: string
  },
  run: () => Promise<QueryExecuteResult>
) =>
  Effect.andThen(RunningQueries, (queries) =>
    queries.run(
      Dialect.Postgres,
      { cancel: Effect.promise(cancel), connectionString, queryId },
      run
    )
  ).pipe(Effect.provideContext(queryContext))

const builder = os.$context<
  { userId: string } & WithEffectContext<QueryServices>
>()
const orpc = builder.use(builder.middleware(({ next }) => next()))
const queryContext = await queryRuntime.context()
const as = (userId: string) => ({ 'effect/context': queryContext, userId })
const router = createQueryRouter(orpc, {
  connection: (_input, context) =>
    Effect.succeed({
      connectionString: '',
      ownerId: context.userId,
    }),
  owner: (context) => Effect.succeed(context.userId),
})

test('only the query owner can cancel a running query', async () => {
  const owner = as('owner-a')
  const otherUser = as('owner-b')
  const connectionString = 'postgres://db.example.test/test'
  const queryId = 'test-query'
  const caller = createQueryRouter(orpc, {
    connection: (_input, context) =>
      Effect.succeed({
        connectionString,
        ownerId: context.userId,
      }),
    owner: (context) => Effect.succeed(context.userId),
  }).postgres
  const started = Promise.withResolvers<null>()
  const finished = Promise.withResolvers<null>()
  const cancel = mock(() => Promise.resolve())
  const txId = await registerTransaction(
    {
      commit: noop,
      execute: (_query, _values, options) =>
        cancellable(
          {
            cancel,
            connectionString,
            queryId: options.queryId,
          },
          async () => {
            started.resolve(null)
            await finished.promise
            return { duration: 0, result: [] }
          }
        ),
      rollback: noop,
    },
    owner.userId
  )
  const running = call(
    caller.executeTransaction,
    { query: 'SELECT 1', queryId, txId, values: [] },
    { context: owner }
  )
  try {
    await Promise.race([started.promise, running])
    const input = { connectionString, queryId }
    await call(caller.cancel, input, { context: otherUser })
    expect(cancel).not.toHaveBeenCalled()
    await call(caller.cancel, input, { context: owner })
    expect(cancel).toHaveBeenCalledTimes(1)
  } finally {
    finished.resolve(null)
    await running
    await transactionQueries.rollbackTransaction({
      ownerId: owner.userId,
      txId,
    })
  }
})

test('cloud transactions ignore a forged client owner for execute, commit and rollback', async () => {
  const beginInput = {
    connectionString: 'http://localhost:8123',
    ownerId: 'attacker',
  }
  const { txId } = await call(router.clickhouse.beginTransaction, beginInput, {
    context: as('owner'),
  })
  const forged = { ownerId: 'owner', query: 'SELECT 1', txId, values: [] }
  const context = as('attacker')
  await expect(
    call(router.postgres.executeTransaction, forged, { context })
  ).rejects.toThrow('no longer open')
  await expect(
    call(router.postgres.commitTransaction, forged, { context })
  ).rejects.toThrow('no longer open')
  await call(router.postgres.rollbackTransaction, forged, { context })
  await expect(
    transactionQueries.executeTransaction({
      ownerId: 'attacker',
      query: 'SELECT 1',
      txId,
      values: [],
    })
  ).rejects.toThrow('no longer open')
  await transactionQueries.rollbackTransaction({ ownerId: 'owner', txId })
  await expect(
    call(router.postgres.commitTransaction, forged, {
      context: as('owner'),
    })
  ).rejects.toThrow('no longer open')
})
