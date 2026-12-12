import { expect, mock, test } from 'bun:test'
import process from 'node:process'

import type { QueryExecuteResult } from '@tamery/connection/queries'
import { RunningQueries } from '@tamery/connection/queries/cancellation'
import type { Executor } from '@tamery/connection/queries/executor'
import type { QueryServices } from '@tamery/connection/queries/executors'
import { queryRuntime } from '@tamery/connection/queries/executors'
import type { TxHandle } from '@tamery/connection/queries/transactions'
import { Transactions } from '@tamery/connection/queries/transactions'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { Context, Effect } from 'effect'

import { queryHandlers } from '.'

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

class User extends Context.Service<User, string>()('test/User') {}

const queryContext = await queryRuntime.context()

const handlersFor = (connectionString: string) =>
  queryHandlers({
    connection: () =>
      Effect.map(Effect.service(User), (ownerId) => ({
        connectionString,
        guardWrite: null,
        ownerId,
        recheck: null,
      })),
    owner: Effect.map(Effect.service(User), (id) => ({ id, rechecked: false })),
  })

const as =
  (userId: string, signal?: AbortSignal) =>
  <A, E>(effect: Effect.Effect<A, E, User | QueryServices>) =>
    Effect.runPromise(
      effect.pipe(
        Effect.provideService(User, userId),
        Effect.provideContext(queryContext)
      ),
      { signal }
    )

const handlers = handlersFor('')

test('only the query owner can cancel a running query', async () => {
  const owner = as('owner-a')
  const otherUser = as('owner-b')
  const connectionString = 'postgres://db.example.test/test'
  const queryId = 'test-query'
  const caller = handlersFor(connectionString)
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
    'owner-a'
  )
  const running = owner(
    caller.ExecuteTransactionQuery({
      dialect: Dialect.Postgres,
      query: 'SELECT 1',
      queryId,
      txId,
      values: [],
    })
  )
  try {
    await Promise.race([started.promise, running])
    const input = { connectionString, queryId }
    await otherUser(caller.CancelQuery({ ...input, dialect: Dialect.Postgres }))
    expect(cancel).not.toHaveBeenCalled()
    await owner(caller.CancelQuery({ ...input, dialect: Dialect.Postgres }))
    expect(cancel).toHaveBeenCalledTimes(1)
  } finally {
    finished.resolve(null)
    await running
    await transactionQueries.rollbackTransaction({
      ownerId: 'owner-a',
      txId,
    })
  }
})

test('cloud transactions ignore a forged client owner for execute, commit and rollback', async () => {
  const beginInput = {
    connectionString: 'http://localhost:8123',
    ownerId: 'attacker',
  }
  const { txId } = await as('owner')(
    handlers.BeginTransaction({ ...beginInput, dialect: Dialect.ClickHouse })
  )
  const forged = { ownerId: 'owner', query: 'SELECT 1', txId, values: [] }
  const attacker = as('attacker')
  await expect(
    attacker(
      handlers.ExecuteTransactionQuery({ ...forged, dialect: Dialect.Postgres })
    )
  ).rejects.toThrow('no longer open')
  await expect(
    attacker(
      handlers.CommitTransaction({ ...forged, dialect: Dialect.Postgres })
    )
  ).rejects.toThrow('no longer open')
  await attacker(
    handlers.RollbackTransaction({ ...forged, dialect: Dialect.Postgres })
  )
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
    as('owner')(
      handlers.CommitTransaction({ ...forged, dialect: Dialect.Postgres })
    )
  ).rejects.toThrow('no longer open')
})

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/postgres'

const postgres = handlersFor(DATABASE_URL)

const disconnecting = <T>(run: (signal: AbortSignal) => Promise<T>) => {
  const controller = new AbortController()
  const running = run(controller.signal)
  return Bun.sleep(500).then(() => {
    controller.abort()
    return running
  })
}

test('a disconnect cancels a running statement on the server and frees its connection', async () => {
  const sleep = 'select pg_sleep(30) as disconnected'
  const started = performance.now()
  await expect(
    disconnecting((signal) =>
      as(
        'owner',
        signal
      )(
        postgres.ExecuteQuery({
          dialect: Dialect.Postgres,
          connectionString: DATABASE_URL,
          query: sleep,
          queryId: 'gone',
        })
      )
    )
  ).rejects.toThrow('interrupted')
  const { result } = await as('owner')(
    postgres.ExecuteQuery({
      dialect: Dialect.Postgres,
      connectionString: DATABASE_URL,
      query: 'select count(*)::int from pg_stat_activity where query = $1',
      values: [sleep],
    })
  )
  expect(result[0]?.rows).toStrictEqual([[0]])
  expect(performance.now() - started).toBeLessThan(10_000)
}, 20_000)

test('a disconnect without a query id lets the statement finish before its connection returns', async () => {
  const started = performance.now()
  await expect(
    disconnecting((signal) =>
      as(
        'owner',
        signal
      )(
        postgres.ExecuteQuery({
          dialect: Dialect.Postgres,
          connectionString: DATABASE_URL,
          query: 'select pg_sleep(2)',
        })
      )
    )
  ).rejects.toThrow('interrupted')
  expect(performance.now() - started).toBeGreaterThanOrEqual(2000)
  const { result } = await as('owner')(
    postgres.ExecuteQuery({
      dialect: Dialect.Postgres,
      connectionString: DATABASE_URL,
      query: 'select 1',
    })
  )
  expect(result[0]?.rows).toStrictEqual([[1]])
}, 20_000)

test('a disconnect leaves a statement in a transaction running and the transaction usable', async () => {
  const owner = as('owner')
  const { txId } = await owner(
    postgres.BeginTransaction({
      dialect: Dialect.Postgres,
      connectionString: DATABASE_URL,
    })
  )
  try {
    await expect(
      disconnecting((signal) =>
        as(
          'owner',
          signal
        )(
          postgres.ExecuteTransactionQuery({
            dialect: Dialect.Postgres,
            query:
              'create temp table survived as select 1 as kept from pg_sleep(1)',
            queryId: 'kept',
            txId,
            values: [],
          })
        )
      )
    ).rejects.toThrow('interrupted')
    expect(
      await owner(
        postgres.GetTransactionStatus({ dialect: Dialect.Postgres, txId })
      )
    ).toBe('open')
    const { result } = await owner(
      postgres.ExecuteTransactionQuery({
        dialect: Dialect.Postgres,
        query: 'select count(*)::int from survived',
        txId,
        values: [],
      })
    )
    expect(result[0]?.rows).toStrictEqual([[1]])
  } finally {
    await owner(
      postgres.RollbackTransaction({ dialect: Dialect.Postgres, txId })
    )
  }
}, 20_000)

test('an explicit cancel still stops a statement in a transaction', async () => {
  const owner = as('owner')
  const { txId } = await owner(
    postgres.BeginTransaction({
      dialect: Dialect.Postgres,
      connectionString: DATABASE_URL,
    })
  )
  try {
    const running = owner(
      postgres.ExecuteTransactionQuery({
        dialect: Dialect.Postgres,
        query: 'select pg_sleep(30)',
        queryId: 'stop',
        txId,
        values: [],
      })
    )
    await Bun.sleep(500)
    await owner(
      postgres.CancelQuery({
        dialect: Dialect.Postgres,
        connectionString: DATABASE_URL,
        queryId: 'stop',
      })
    )
    await expect(running).rejects.toThrow(
      'Canceling statement due to user request'
    )
    expect(
      await owner(
        postgres.GetTransactionStatus({ dialect: Dialect.Postgres, txId })
      )
    ).toBe('failed')
  } finally {
    await owner(
      postgres.RollbackTransaction({ dialect: Dialect.Postgres, txId })
    )
  }
}, 20_000)

test('a read-only connection checks every statement and never writes', async () => {
  const readOnly = queryHandlers({
    connection: () =>
      Effect.map(Effect.service(User), (ownerId) => ({
        connectionString: DATABASE_URL,
        guardWrite: (query: string) =>
          query.startsWith('select')
            ? Effect.void
            : Effect.fail(new Error('Only reads')),
        ownerId,
        recheck: null,
      })),
    owner: Effect.map(Effect.service(User), (id) => ({ id, rechecked: false })),
  })
  const owner = as('owner')
  const input = { connectionId: 'shared', dialect: Dialect.Postgres }
  const { result } = await owner(
    readOnly.ExecuteQuery({
      ...input,
      query: "select current_setting('transaction_read_only')",
    })
  )
  expect(result[0]?.rows).toStrictEqual([['on']])
  await expect(
    owner(readOnly.ExecuteQuery({ ...input, query: 'drop table x' }))
  ).rejects.toThrow('Only reads')
  const { txId } = await owner(readOnly.OpenSession(input))
  await expect(
    owner(
      readOnly.ExecuteTransactionQuery({
        dialect: Dialect.Postgres,
        query: 'commit',
        txId,
        values: [],
      })
    )
  ).rejects.toThrow('Only reads')
  await owner(readOnly.RollbackTransaction({ dialect: Dialect.Postgres, txId }))
})

test('a read-only commit rolls back, so a session setting never outlives it', async () => {
  const lenient = queryHandlers({
    connection: () =>
      Effect.map(Effect.service(User), (ownerId) => ({
        connectionString: DATABASE_URL,
        guardWrite: () => Effect.void,
        ownerId,
        recheck: null,
      })),
    owner: Effect.map(Effect.service(User), (id) => ({ id, rechecked: false })),
  })
  const viewer = as('viewer')
  const input = { connectionId: 'shared', dialect: Dialect.Postgres }
  const { txId } = await viewer(lenient.OpenSession(input))
  await viewer(
    lenient.ExecuteTransactionQuery({
      dialect: Dialect.Postgres,
      query: "select set_config('application_name', 'poisoned', false)",
      txId,
      values: [],
    })
  )
  await viewer(lenient.CommitTransaction({ dialect: Dialect.Postgres, txId }))
  const { result } = await as('owner')(
    postgres.ExecuteQuery({
      connectionString: DATABASE_URL,
      dialect: Dialect.Postgres,
      query: "select current_setting('application_name')",
    })
  )
  expect(result[0]?.rows).not.toStrictEqual([['poisoned']])
})

test('a rechecked caller loses an open transaction once the recheck fails, and reaches none it did not open', async () => {
  let allowed = true
  const rechecked = queryHandlers({
    connection: () =>
      Effect.map(Effect.service(User), (ownerId) => ({
        connectionString: DATABASE_URL,
        guardWrite: null,
        ownerId,
        recheck: Effect.suspend(() =>
          allowed ? Effect.succeed(null) : Effect.fail(new Error('Revoked'))
        ),
      })),
    owner: Effect.map(Effect.service(User), (id) => ({ id, rechecked: true })),
  })
  const teammate = as('teammate')
  const { txId } = await teammate(
    rechecked.BeginTransaction({
      connectionId: 'shared',
      dialect: Dialect.Postgres,
    })
  )
  const step = () =>
    teammate(
      rechecked.ExecuteTransactionQuery({
        dialect: Dialect.Postgres,
        query: 'select 1',
        txId,
        values: [],
      })
    )
  await step()
  allowed = false
  await expect(step()).rejects.toThrow('Revoked')
  allowed = true
  await expect(step()).rejects.toThrow('no longer open')
  await expect(
    teammate(
      rechecked.GetTransactionStatus({
        dialect: Dialect.Postgres,
        txId: 'forged',
      })
    )
  ).rejects.toThrow('no longer open')
})

test('a rechecked caller who loses write access loses the writable transaction too, so a read never runs in it', async () => {
  let guardWrite: ((query: string) => Effect.Effect<void, Error>) | null = null
  const rechecked = queryHandlers({
    connection: () =>
      Effect.map(Effect.service(User), (ownerId) => ({
        connectionString: DATABASE_URL,
        guardWrite: null,
        ownerId,
        recheck: Effect.sync(() => guardWrite),
      })),
    owner: Effect.map(Effect.service(User), (id) => ({ id, rechecked: true })),
  })
  const teammate = as('teammate')
  const { txId } = await teammate(
    rechecked.BeginTransaction({
      connectionId: 'shared',
      dialect: Dialect.Postgres,
    })
  )
  const step = () =>
    teammate(
      rechecked.ExecuteTransactionQuery({
        dialect: Dialect.Postgres,
        query: 'select 1',
        txId,
        values: [],
      })
    )
  await step()
  guardWrite = (query) =>
    query.startsWith('select')
      ? Effect.void
      : Effect.fail(new Error('Only reads'))
  await expect(step()).rejects.toThrow('Only reads')
  guardWrite = null
  await expect(step()).rejects.toThrow('no longer open')
})
