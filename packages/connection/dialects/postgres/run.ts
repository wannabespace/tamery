import { once } from 'node:events'

import { Dialect } from '@tamery/shared/enums/connection-type'
import type { MaybePromise } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { ClientBase, Pool, Query, QueryArrayConfig, QueryResult } from 'pg'

import type { RunOptions, TransactionStatus } from '../../queries'
import { NO_ROW_COUNT, resultSet } from '../../queries'
import type { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { pg } from './driver'

export const TRANSACTION_STATUS = {
  E: 'failed',
  I: 'ended',
  T: 'open',
} as const satisfies Record<string, TransactionStatus>

// WARN(contract): Called before the query runs: the busy connection answers nothing else.
export type PrepareCancel = (
  client: ClientBase,
  pool: Pool
) => MaybePromise<(query: Query) => MaybePromise<void>>

// WARN(engine): Asked once per pooled client, not read from pg's `processID`: behind PgBouncer that is the pooler's key, not the server's pid.
const backendPids = new WeakMap<ClientBase, number>()

const backendPid = async (client: ClientBase) => {
  const cached = backendPids.get(client)
  if (cached !== undefined) {
    return cached
  }
  const { rows } = await client.query<{ pid: number }>(
    'SELECT pg_backend_pid() AS pid'
  )
  const pid = rows[0]?.pid
  if (pid !== undefined) {
    backendPids.set(client, pid)
  }
  return pid
}

// WARN(race): The pool's one connection is busy, so `pg_cancel_backend` needs its own.
const cancelBackend: PrepareCancel = async (client, pool) => {
  const pid = await backendPid(client)
  return async () => {
    if (pid === undefined) {
      return
    }
    const canceller = new pg.Client(pool.options)
    await canceller.connect()
    try {
      await canceller.query('SELECT pg_cancel_backend($1)', [pid])
    } finally {
      await canceller.end()
    }
  }
}

export const runOn = Effect.fn(function* runOn(
  queries: typeof RunningQueries.Service,
  client: ClientBase,
  {
    connectionString,
    pool,
    prepareCancel = cancelBackend,
    sql,
    values,
  }: {
    connectionString: string
    pool: Pool
    prepareCancel?: PrepareCancel
    sql: string
    values: unknown[]
  },
  { maxRows = Infinity, queryId }: RunOptions
) {
  // WARN(race): Nothing can cancel this lookup yet, and an abandoned one would hand the connection back while it still runs.
  const cancelQuery = queryId
    ? yield* driverCall(Dialect.Postgres, () =>
        Promise.resolve(prepareCancel(client, pool))
      ).pipe(Effect.uninterruptible)
    : null
  const start = performance.now()
  const config: QueryArrayConfig = { rowMode: 'array', text: sql, values }
  const query = new pg.Query(config)
  const [results = []]: (QueryResult | QueryResult[])[] = yield* queries.run(
    Dialect.Postgres,
    {
      cancel: driverCall(Dialect.Postgres, async () => {
        await cancelQuery?.(query)
      }),
      connectionString,
      queryId,
    },
    () =>
      once(
        client
          .query(query)
          // WARN(engine): A `row` listener stops pg filling `rows` itself.
          .on('row', (row: unknown[], result) => {
            if (result && result.rows.length <= maxRows) {
              result.rows.push(row)
            }
          }),
        'end'
      )
  )
  return {
    duration: performance.now() - start,
    result: [results].flat().map((item) =>
      resultSet(
        {
          affectedRows: item.fields.length === 0 ? item.rowCount : NO_ROW_COUNT,
          columns: item.fields.map((field) => field.name),
          rows: item.rows,
        },
        maxRows
      )
    ),
  }
})
