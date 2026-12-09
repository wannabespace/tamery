import { rowObjects } from '@tamery/connection/queries'
import { toQueryPayload } from '@tamery/connection/queries/kysely'
import type { Dialect, SqlDialect } from '@tamery/shared/enums/connection-type'
import { Effect, Exit, Fiber, Schedule } from 'effect'
import type {
  CompiledQuery,
  DatabaseConnection,
  Driver,
  QueryResult,
  TransactionSettings,
} from 'kysely'

import { reportConnectionFailure } from '~/core/connection/diagnosis'
import type { MachineClients } from '~/core/runtime/machine/client'
import { runtime } from '~/core/runtime/runtime'

import type { DialectOptions, Transport } from './transport'
import { fromDesktop, fromServer, QueryTransport } from './transport'

interface QueryPayload {
  query: string
  values: unknown[]
  queryId?: string
}

const release = (txId: string) =>
  Effect.andThen(QueryTransport, (transport) => transport.release(txId))

export const createDialectProvider = (
  dialect: Dialect,
  options: DialectOptions
) => {
  const { connectionString } = options
  const maxRows = options.resultSets?.maxRows
  const current = Effect.andThen(QueryTransport, (transport) =>
    transport.current(dialect, options)
  )
  const pinned = (txId: string) =>
    Effect.andThen(QueryTransport, (transport) =>
      transport.pinned(dialect, options, txId)
    )

  const send = (t: Transport, payload: QueryPayload, txId: string | null) => {
    if (txId) {
      const args = { txId, ...payload, maxRows }
      return t.kind === 'electron'
        ? fromDesktop(() => t.electron.executeTransaction(args))
        : fromServer(t.proxy.ExecuteTransactionQuery({ ...args, dialect }))
    }
    return t.kind === 'electron'
      ? fromDesktop(() =>
          t.electron.execute({ connectionString, ...payload, maxRows })
        )
      : fromServer(
          t.proxy.ExecuteQuery({ ...t.input, ...payload, dialect, maxRows })
        )
  }

  const cancel = (t: Transport, queryId: string) =>
    t.kind === 'electron'
      ? fromDesktop(() => t.electron.cancel({ connectionString, queryId }))
      : fromServer(t.proxy.CancelQuery({ ...t.input, dialect, queryId }))

  const close = <E>(
    txId: string,
    end: (t: Transport) => Effect.Effect<void, E, MachineClients>
  ) => Effect.andThen(pinned(txId), end).pipe(Effect.ensuring(release(txId)))

  return {
    beginTransaction: (settings: TransactionSettings) =>
      Effect.andThen(QueryTransport, (transport) =>
        transport.open(dialect, options, (t) =>
          t.kind === 'electron'
            ? fromDesktop(() =>
                t.electron.beginTransaction({ connectionString, ...settings })
              )
            : fromServer(
                t.proxy.BeginTransaction({ ...t.input, ...settings, dialect })
              )
        )
      ),
    cancel,
    commitTransaction: (params: { txId: string }) =>
      close(params.txId, (t) =>
        t.kind === 'electron'
          ? fromDesktop(() => t.electron.commitTransaction(params))
          : fromServer(t.proxy.CommitTransaction({ ...params, dialect }))
      ),
    current,
    execute: (payload: QueryPayload) =>
      Effect.andThen(current, (t) => send(t, payload, null)),
    executeTransaction: ({
      txId,
      ...payload
    }: QueryPayload & { txId: string }) =>
      Effect.andThen(pinned(txId), (t) => send(t, payload, txId)),
    openSession: () =>
      Effect.andThen(QueryTransport, (transport) =>
        transport.open(dialect, options, (t) =>
          t.kind === 'electron'
            ? fromDesktop(() => t.electron.openSession({ connectionString }))
            : fromServer(t.proxy.OpenSession({ ...t.input, dialect }))
        )
      ),
    pinned,
    rollbackTransaction: (params: { txId: string }) =>
      close(params.txId, (t) =>
        t.kind === 'electron'
          ? fromDesktop(() => t.electron.rollbackTransaction(params))
          : fromServer(t.proxy.RollbackTransaction({ ...params, dialect }))
      ),
    send,
    transactionStatus: (params: { txId: string }) =>
      Effect.andThen(pinned(params.txId), (t) =>
        t.kind === 'electron'
          ? fromDesktop(() => t.electron.transactionStatus(params))
          : fromServer(t.proxy.GetTransactionStatus({ ...params, dialect }))
      ).pipe(
        Effect.tap((status) =>
          status === 'ended' ? release(params.txId) : Effect.void
        )
      ),
  }
}

export const createStatementRunner = (
  dialect: Dialect,
  options: DialectOptions
) => {
  const provider = createDialectProvider(dialect, options)

  const run = (
    payload: Required<QueryPayload>,
    txId: string | null,
    logged: Pick<QueryPayload, 'query' | 'values'> = payload
  ) =>
    Effect.gen(function* runStatement() {
      const t = yield* txId ? provider.pinned(txId) : provider.current
      const finish = options.log?.(logged)
      const statement = provider.send(t, payload, txId).pipe(
        Effect.tapError((failure) =>
          Effect.sync(() => {
            if (options.connectionId || options.resourceId) {
              reportConnectionFailure(failure, options.connectionString)
            }
          })
        ),
        Effect.onExit((exit) =>
          Effect.sync(() =>
            finish?.(
              Exit.isSuccess(exit)
                ? Exit.succeed({
                    duration: exit.value.duration,
                    result: options.resultSets
                      ? exit.value.result
                      : rowObjects(exit.value.result),
                  })
                : exit
            )
          )
        )
      )
      // WARN(race): An interrupted run sends `cancel` and waits for the statement it stopped, whose connection is free only then.
      return yield* Effect.uninterruptibleMask((restore) =>
        Effect.gen(function* cancellable() {
          const fiber = yield* Effect.forkChild(restore(statement))
          return yield* restore(Fiber.join(fiber)).pipe(
            Effect.onInterrupt(() =>
              Effect.andThen(
                Effect.forkDetach(
                  provider.cancel(t, payload.queryId).pipe(
                    Effect.retry({
                      schedule: Schedule.spaced('1 second'),
                      times: 2,
                    }),
                    Effect.timeout('10 seconds'),
                    Effect.ignoreCause({ log: true })
                  )
                ),
                Fiber.await(fiber)
              )
            )
          )
        })
      )
    })

  return { provider, run }
}

type ExecuteStatement = (
  compiledQuery: CompiledQuery,
  txId: string | null
) => Promise<unknown[]>

class TransportConnection implements DatabaseConnection {
  txId: string | null = null
  readonly execute: ExecuteStatement

  constructor(execute: ExecuteStatement) {
    this.execute = execute
  }

  async executeQuery<R>(compiledQuery: CompiledQuery): Promise<QueryResult<R>> {
    const rows = await this.execute(compiledQuery, this.txId)
    return { rows: rows as R[] }
  }

  // oxlint-disable-next-line class-methods-use-this -- Kysely's `DatabaseConnection` declares it as a method
  streamQuery(): never {
    throw new Error('Not implemented')
  }
}

const toTransportConnection = (connection: DatabaseConnection) => {
  if (!(connection instanceof TransportConnection)) {
    throw new TypeError('Transaction state missing for acquired connection')
  }
  return connection
}

export const createKyselyDriver = (
  dialect: SqlDialect,
  options: DialectOptions
) => {
  const { provider, run } = createStatementRunner(dialect, options)
  const execute = async (compiledQuery: CompiledQuery, txId: string | null) => {
    const { result } = await runtime.runPromise(
      run(
        {
          ...toQueryPayload(dialect, compiledQuery),
          queryId: compiledQuery.queryId.queryId,
        },
        txId ?? options.txId ?? null,
        {
          query: compiledQuery.sql,
          values: [...compiledQuery.parameters],
        }
      ),
      { signal: options.signal }
    )
    return options.resultSets ? result : rowObjects(result)
  }

  return {
    acquireConnection: () => Promise.resolve(new TransportConnection(execute)),
    async beginTransaction(connection, settings) {
      const state = toTransportConnection(connection)
      const { txId } = await runtime.runPromise(
        provider.beginTransaction(settings)
      )
      state.txId = txId
    },
    async commitTransaction(connection) {
      const state = toTransportConnection(connection)
      if (!state.txId) {
        return
      }
      options.signal?.throwIfAborted()
      await runtime.runPromise(provider.commitTransaction({ txId: state.txId }))
      state.txId = null
    },
    destroy: () => Promise.resolve(),
    init: () => Promise.resolve(),
    async releaseConnection(connection) {
      const state = toTransportConnection(connection)
      if (!state.txId) {
        return
      }
      const { txId } = state
      state.txId = null
      await runtime.runPromise(
        provider.rollbackTransaction({ txId }).pipe(Effect.ignore)
      )
    },
    async rollbackTransaction(connection) {
      const state = toTransportConnection(connection)
      if (!state.txId) {
        return
      }
      const { txId } = state
      state.txId = null
      await runtime.runPromise(provider.rollbackTransaction({ txId }))
    },
  } satisfies Driver
}
