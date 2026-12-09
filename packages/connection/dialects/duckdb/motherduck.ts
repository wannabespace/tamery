import type { EventEmitter } from 'node:events'
import { once } from 'node:events'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
import { Effect } from 'effect'
import type { ClientBase, Pool } from 'pg'

import { connectionParts } from '../../connection-parts'
import { forwarding } from '../../forwarding'
import { readConnectionString } from '../../parse-connection-string'
import type { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { perConnection } from '../../queries/per-connection'
import type { TxHandle } from '../../queries/transactions'
import { pg } from '../postgres/driver'
import type { PrepareCancel } from '../postgres/run'
import { runOn, TRANSACTION_STATUS } from '../postgres/run'
import type { DuckdbTransport } from './run'

const MOTHERDUCK_USER = 'postgres'
const WORKSPACE_DATABASE = 'md:'

// WARN(engine): MotherDuck speaks the Postgres wire protocol through pg, so its driver failures are pg's.
const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.Postgres, call)

const openPool = Effect.fn(function* openPool(connectionString: string) {
  const { database, host, password } = readConnectionString(connectionString)
  const port = connectionParts.port(connectionParts.parse(connectionString))
  const tunnel = yield* forwarding.open(Dialect.Postgres, connectionString)
  const pool = new pg.Pool({
    ...(tunnel && { stream: tunnel.socket }),
    connectionTimeoutMillis: 30_000,
    database: database || WORKSPACE_DATABASE,
    host,
    max: 1,
    password: () => password,
    port: Number(port),
    ssl: true,
    user: MOTHERDUCK_USER,
  })
  pool.on('error', logDriverError)
  yield* driver(() => pool.query('SELECT 1')).pipe(
    Effect.onError(() => Effect.promise(() => Promise.allSettled([pool.end()])))
  )
  return pool
})

const CANCEL_TIMEOUT_MS = 5000

interface PgInternals {
  connection: EventEmitter & {
    cancel: (processID: number, secretKey: number) => void
    connect: (port?: number, host?: string) => void
    requestSsl: () => void
    stream: { destroy: () => void }
  }
  processID: number
  secretKey: number
}

// WARN(engine): The endpoint has no `pg_cancel_backend`, and pg's `cancel` sends before TLS, which the endpoint requires.
const cancelOnWire: PrepareCancel = (client, pool) => async () => {
  const busy = client as unknown as PgInternals
  const { connection } = new pg.Client(pool.options) as unknown as PgInternals
  connection.once('connect', () => connection.requestSsl())
  connection.once('sslconnect', () =>
    connection.cancel(busy.processID, busy.secretKey)
  )
  connection.connect(pool.options.port, pool.options.host)
  try {
    await once(connection, 'end', {
      signal: AbortSignal.timeout(CANCEL_TIMEOUT_MS),
    })
  } finally {
    connection.stream.destroy()
  }
}

const pooled = (pool: Pool) =>
  Effect.acquireRelease(
    driver(() => pool.connect()),
    (client) => Effect.sync(() => client.release())
  )

export const makeMotherduckTransport = Effect.fn(
  function* makeMotherduckTransport(queries: typeof RunningQueries.Service) {
    const getPool = yield* perConnection((connectionString) =>
      Effect.acquireRelease(openPool(connectionString), (pool) =>
        Effect.orDie(driver(() => pool.end()))
      )
    )

    const handleOn = (
      client: ClientBase,
      { connectionString, pool }: { connectionString: string; pool: Pool }
    ): TxHandle => ({
      commit: Effect.asVoid(driver(() => client.query('COMMIT'))),
      execute: (sql, values, options) =>
        runOn(
          queries,
          client,
          { connectionString, pool, prepareCancel: cancelOnWire, sql, values },
          options
        ),
      rollback: Effect.asVoid(driver(() => client.query('ROLLBACK'))),
      status: Effect.sync(
        () => TRANSACTION_STATUS[client.getTransactionStatus() ?? 'I']
      ),
    })

    return {
      openSession: (connectionString) =>
        Effect.gen(function* openSession() {
          const pool = yield* getPool(connectionString)
          const client = yield* Effect.acquireRelease(
            Effect.suspend(() => {
              const session = new pg.Client(pool.options)
              return Effect.as(
                driver(() => session.connect()),
                session
              )
            }),
            (session) => Effect.orDie(driver(() => session.end()))
          )
          client.on('error', logDriverError)
          return handleOn(client, { connectionString, pool })
        }),

      run: ({ connectionString, sql, values, ...options }) =>
        Effect.scoped(
          Effect.gen(function* run() {
            const pool = yield* getPool(connectionString)
            const client = yield* pooled(pool)
            return yield* runOn(
              queries,
              client,
              {
                connectionString,
                pool,
                prepareCancel: cancelOnWire,
                sql,
                values,
              },
              options
            )
          })
        ),

      transaction: (connectionString, readOnly) =>
        Effect.gen(function* transaction() {
          const pool = yield* getPool(connectionString)
          const client = yield* pooled(pool)
          yield* driver(() =>
            client.query(
              readOnly ? 'BEGIN TRANSACTION READ ONLY' : 'BEGIN TRANSACTION'
            )
          )
          return handleOn(client, { connectionString, pool })
        }),
    } satisfies DuckdbTransport
  }
)
