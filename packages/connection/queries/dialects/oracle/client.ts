import { createRequire } from 'node:module'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'
import type * as OracleDb from 'oracledb'

import { getDriverConfig } from '../../../parse-connection-string'
import { parseSSLConfig } from '../../../ssl/oracle'
import { describeConnectionString } from '../../../utils'
import { driverCall } from '../../driver'
import { perConnection } from '../../per-connection'

export const oracledb = createRequire(import.meta.url)(
  'oracledb'
) as typeof OracleDb

// WARN: Sync with `values.ts`: a string bound to a date converts through these; TIMESTAMP WITH LOCAL TIME ZONE reads and binds in this zone.
const SESSION_SETTINGS = `ALTER SESSION SET NLS_DATE_FORMAT = 'YYYY-MM-DD HH24:MI:SS' NLS_TIMESTAMP_FORMAT = 'YYYY-MM-DD HH24:MI:SS.FF' NLS_TIMESTAMP_TZ_FORMAT = 'YYYY-MM-DD HH24:MI:SS.FF TZH:TZM' TIME_ZONE = '+00:00'`

const connectionConfig = (
  connectionString: string
): OracleDb.ConnectionAttributes => {
  if (describeConnectionString(connectionString).usesSsh) {
    throw new Error('Oracle connections cannot use an SSH tunnel.')
  }
  const { database, host, password, port, searchParams, user } =
    getDriverConfig(connectionString)
  const address = host.includes(':') ? `[${host}]` : host
  return {
    connectString: `${parseSSLConfig(searchParams) ? 'tcps://' : ''}${address}${port ? `:${port}` : ''}/${database ?? ''}`,
    password,
    user,
  }
}

export const connect = (connectionString: string) =>
  Effect.suspend(() => {
    const config = connectionConfig(connectionString)
    return driverCall(Dialect.Oracle, async () => {
      const connection = await oracledb.getConnection(config)
      await connection.execute(SESSION_SETTINGS)
      return connection
    })
  })

export const makePools = perConnection((connectionString) =>
  Effect.acquireRelease(
    Effect.suspend(() => {
      const config = connectionConfig(connectionString)
      return driverCall(Dialect.Oracle, () =>
        oracledb.createPool({
          ...config,
          poolMax: 1,
          sessionCallback: async (connection, _tag, done) => {
            try {
              await connection.execute(SESSION_SETTINGS)
              done()
            } catch (error) {
              done(error)
            }
          },
        })
      )
    }),
    (pool) => Effect.orDie(driverCall(Dialect.Oracle, () => pool.close()))
  )
)
