import { once } from 'node:events'
import { createRequire } from 'node:module'
import type net from 'node:net'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
import { Effect } from 'effect'
import type * as mssqlModule from 'mssql'

import type { Destination } from '../../forwarding'
import { forwarding } from '../../forwarding'
import { getDriverConfig } from '../../parse-connection-string'
import { driverCall } from '../../queries/driver'
import { perConnection } from '../../queries/per-connection'
import { parseSSLConfig } from './ssl'

export const mssql = createRequire(import.meta.url)(
  'mssql'
) as typeof mssqlModule

export const poolConfig = Effect.fn(function* poolConfig(
  connectionString: string
) {
  const { database, host, password, port, searchParams, user } =
    getDriverConfig(connectionString)
  const tunnel = yield* forwarding.open(Dialect.MSSQL, connectionString)
  const config: mssqlModule.config = {
    database,
    options: {
      ...parseSSLConfig(searchParams),
      ...(tunnel && {
        // WARN(cast): tedious types its connector without arguments but passes the address it dials: a named instance's port or an Azure SQL redirect.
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
  return config
})

export const makePools = perConnection((connectionString) =>
  Effect.acquireRelease(
    poolConfig(connectionString).pipe(
      Effect.flatMap((config) =>
        driverCall(Dialect.MSSQL, () => {
          const pool = new mssql.ConnectionPool(config)
          pool.on('error', logDriverError)
          return pool.connect()
        })
      )
    ),
    (pool) => Effect.orDie(driverCall(Dialect.MSSQL, () => pool.close()))
  )
)
