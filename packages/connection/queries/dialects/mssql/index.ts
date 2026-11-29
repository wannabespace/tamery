import { logDriverError } from '@tamery/shared/sanitize-log'

import type { QueryExecutor } from '../..'
import { handleQueryError } from '../..'
import { cancel } from '../../cancellation'
import { registerTransaction, transactionQueries } from '../../transactions'
import { getPool, mssql, poolConfig } from './client'
import { runRequest } from './run'

const XACT_UNCOMMITTABLE = -1

export const query = {
  ...transactionQueries,

  beginTransaction: handleQueryError(async ({ connectionString, ownerId }) => {
    const pool = await getPool(connectionString)
    const transaction = pool.transaction()
    // oxlint-disable-next-line tamery/no-comments
    // SQL Server rolls back a transaction a statement aborts, and mssql's rollback() then rejects with EABORT, replacing the statement's error.
    let aborted = false
    transaction.on('rollback', (byServer: boolean) => {
      aborted = byServer
    })
    await transaction.begin()

    const txId = registerTransaction(
      {
        commit: () => transaction.commit(),
        execute: (sql, values, options) =>
          runRequest(
            transaction.request(),
            { connectionString, sql, values },
            options
          ),
        release: async () => {
          // oxlint-disable-next-line tamery/no-comments
          // mssql's `Transaction` releases its connection itself on commit/rollback.
        },
        rollback: () => (aborted ? undefined : transaction.rollback()),
      },
      ownerId
    )
    return { txId }
  }),

  cancel,

  execute: handleQueryError(
    async ({ connectionString, query: sql, values = [], ...options }) => {
      const pool = await getPool(connectionString)
      return runRequest(
        pool.request(),
        { connectionString, sql, values },
        options
      )
    }
  ),

  openSession: handleQueryError(async ({ connectionString, ownerId }) => {
    const config = await poolConfig(connectionString)
    const session = await new mssql.ConnectionPool({
      ...config,
      // oxlint-disable-next-line tamery/no-comments
      // `min: 1` keeps the idle reaper off the one connection, which would roll the transaction back.
      pool: { max: 1, min: 1 },
    }).connect()
    session.on('error', logDriverError)
    const txId = registerTransaction(
      {
        commit: async () => {
          await session.request().batch('COMMIT')
        },
        execute: (sql, values, options) =>
          runRequest(
            session.request(),
            // oxlint-disable-next-line tamery/no-comments
            // Not `query`: sp_executesql rejects a batch leaving a transaction open (error 266) and drops its #temp tables.
            { batch: true, connectionString, sql, values },
            options
          ),
        release: () => session.close(),
        rollback: async () => {
          await session.request().batch('ROLLBACK')
        },
        status: async () => {
          const { recordset } = await session
            .request()
            .query<{ count: number; state: number }>(
              'SELECT @@TRANCOUNT AS count, XACT_STATE() AS state'
            )
          const [row] = recordset
          if (!row?.count) {
            return 'ended'
          }
          return row.state === XACT_UNCOMMITTABLE ? 'failed' : 'open'
        },
      },
      ownerId
    )
    return { txId }
  }),
} satisfies QueryExecutor
