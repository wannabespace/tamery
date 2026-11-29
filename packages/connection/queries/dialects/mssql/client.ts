import { once } from 'node:events'
import { createRequire } from 'node:module'
import type net from 'node:net'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type * as mssqlModule from 'mssql'

import type { Destination } from '../../../forwarding'
import { forwarding } from '../../../forwarding'
import { getDriverConfig } from '../../../parse-connection-string'
import { parseSSLConfig } from '../../../ssl/mssql'
import { driverCall } from '../../driver'
import { perConnection } from '../../per-connection'

export const mssql = createRequire(import.meta.url)(
  'mssql'
) as typeof mssqlModule

export const poolConfig = async (
  connectionString: string
): Promise<mssqlModule.config> => {
  const { database, host, password, port, searchParams, user } =
    getDriverConfig(connectionString)
  const tunnel = await forwarding.of(connectionString)
  return {
    database,
    options: {
      ...parseSSLConfig(searchParams),
      ...(tunnel && {
        // WARN: tedious types its connector without arguments but passes the address it dials: a named instance's port or an Azure SQL redirect.
        connector: (async (destination: Destination) => {
          const socket = tunnel.socketTo(destination)
          await once(socket, 'connect')
          return socket as unknown as net.Socket
        }) as () => Promise<net.Socket>,
      }),
    },
    password,
    pool: { max: 1 },
    port,
    requestTimeout: 0,
    server: host,
    user,
  }
}

export const makePools = perConnection((connectionString) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      catch: toError,
      try: () => poolConfig(connectionString),
    }).pipe(
      Effect.flatMap((config) => {
        const pool = new mssql.ConnectionPool(config)
        pool.on('error', logDriverError)
        return driverCall(Dialect.MSSQL, () => pool.connect())
      })
    ),
    (pool) => Effect.orDie(driverCall(Dialect.MSSQL, () => pool.close()))
  )
)
