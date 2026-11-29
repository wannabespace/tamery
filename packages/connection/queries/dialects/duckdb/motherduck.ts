import type { EventEmitter } from 'node:events'
import { once } from 'node:events'

import { logDriverError } from '@tamery/shared/sanitize-log'
import { memoize } from 'memoza'
import type { ClientBase, Pool } from 'pg'

import { connectionParts } from '../../../connection-parts'
import { forwarding } from '../../../forwarding'
import { readConnectionString } from '../../../parse-connection-string'
import type { TxHandle } from '../../transactions'
import { pg } from '../pg/client'
import type { PrepareCancel } from '../pg/run'
import { runOn, TRANSACTION_STATUS } from '../pg/run'
import type { DuckdbTransport } from './run'

const MOTHERDUCK_USER = 'postgres'
const WORKSPACE_DATABASE = 'md:'

const getPool = memoize(async (connectionString: string) => {
  const { database, host, password } = readConnectionString(connectionString)
  const port = connectionParts.port(connectionParts.parse(connectionString))
  const tunnel = await forwarding.of(connectionString)
  const pool = new pg.Pool({
    ...(tunnel && { stream: tunnel.socket }),
    connectionTimeoutMillis: 30_000,
    database: database || WORKSPACE_DATABASE,
    host,
    max: 1,
    // oxlint-disable-next-line tamery/no-comments
    // Only a function keeps pg from falling back to `PGPASSWORD` and `~/.pgpass`.
    password: () => password,
    port: Number(port),
    ssl: true,
    user: MOTHERDUCK_USER,
  })
  pool.on('error', logDriverError)
  await pool.query('SELECT 1')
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

// oxlint-disable-next-line tamery/no-comments
// The endpoint has no `pg_cancel_backend`, and pg's `cancel` sends before TLS, which the endpoint requires.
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

const handleOn = (
  client: ClientBase,
  {
    connectionString,
    pool,
    release,
  }: { connectionString: string; pool: Pool; release: () => Promise<void> }
): TxHandle => ({
  commit: async () => {
    await client.query('COMMIT')
  },
  execute: (sql, values, options) =>
    runOn(
      client,
      { connectionString, pool, prepareCancel: cancelOnWire, sql, values },
      options
    ),
  release,
  rollback: async () => {
    await client.query('ROLLBACK')
  },
  status: () =>
    Promise.resolve(TRANSACTION_STATUS[client.getTransactionStatus() ?? 'I']),
})

export const motherduckTransport = {
  openSession: async (connectionString) => {
    const pool = await getPool(connectionString)
    const client = new pg.Client(pool.options)
    await client.connect()
    // oxlint-disable-next-line tamery/no-comments
    // An unhandled `error` (the server dropping the connection) would crash the process.
    client.on('error', logDriverError)
    return handleOn(client, {
      connectionString,
      pool,
      release: () => client.end(),
    })
  },

  run: async ({ connectionString, sql, values, ...options }) => {
    const pool = await getPool(connectionString)
    const client = await pool.connect()
    try {
      return await runOn(
        client,
        { connectionString, pool, prepareCancel: cancelOnWire, sql, values },
        options
      )
    } finally {
      client.release()
    }
  },

  transaction: async (connectionString, readOnly) => {
    const pool = await getPool(connectionString)
    const client = await pool.connect()
    try {
      await client.query(
        readOnly ? 'BEGIN TRANSACTION READ ONLY' : 'BEGIN TRANSACTION'
      )
    } catch (error) {
      client.release()
      throw error
    }
    return handleOn(client, {
      connectionString,
      pool,
      release: () => {
        client.release()
        return Promise.resolve()
      },
    })
  },
} satisfies DuckdbTransport
