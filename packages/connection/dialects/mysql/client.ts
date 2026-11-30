import { createRequire } from 'node:module'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { Result } from 'better-result'
import { Effect } from 'effect'
import type { PoolOptions } from 'mysql2'
import type * as mysql2Promise from 'mysql2/promise'

import { toDriverError } from '../../errors/to-driver-error'
import { forwarding } from '../../forwarding'
import { getDriverConfig } from '../../parse-connection-string'
import { driverCall } from '../../queries/driver'
import { perConnection } from '../../queries/per-connection'
import { readSSLFiles } from '../../read-ssl-files'
import { defaultSSLConfig, parseSSLConfig } from './ssl'

export const mysql2 = createRequire(import.meta.url)(
  'mysql2/promise'
) as typeof mysql2Promise

const connect = (conf: PoolOptions) =>
  Result.tryPromise({
    catch: (error) => error,
    try: async () => {
      const pool = mysql2.createPool(conf)
      // WARN: A pool whose probe failed is ended here: only the returned one is released, and a dropped one keeps its socket (and SSH channel).
      await pool.query('SELECT 1').catch(async (error: unknown) => {
        await Promise.allSettled([pool.end()])
        throw error
      })
      return { conf, pool }
    },
  })

const refusesTls = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  error.code === 'HANDSHAKE_NO_SSL_SUPPORT'

const openPool = Effect.fn(function* openPool(connectionString: string) {
  const { searchParams, ...config } = getDriverConfig(connectionString)
  const ssl = yield* Effect.try({
    catch: (cause) => toDriverError(Dialect.MySQL, cause),
    try: () => parseSSLConfig(searchParams),
  })
  const tunnel = yield* forwarding.open(Dialect.MySQL, connectionString)
  const conf: PoolOptions = {
    ...config,
    // WARN: mysql2 keeps an idle connection forever by default, holding the tunnel's SSH session open.
    ...(tunnel && { maxIdle: 0, stream: tunnel.socket }),
    connectionLimit: 1,
    dateStrings: true,
    supportBigNumbers: true,
    ...(ssl !== false && { ssl: readSSLFiles(ssl ?? defaultSSLConfig) }),
  }

  return yield* driverCall(Dialect.MySQL, async () => {
    const secure = await connect(conf)
    const result =
      ssl === undefined &&
      (tunnel?.encrypted ?? true) &&
      secure.isErr() &&
      refusesTls(secure.error)
        ? await connect({ ...conf, ssl: undefined })
        : secure
    if (result.isErr()) {
      throw result.error
    }
    return result.value
  })
})

export const makePools = perConnection((connectionString) =>
  Effect.acquireRelease(openPool(connectionString), ({ pool }) =>
    Effect.orDie(driverCall(Dialect.MySQL, () => pool.end()))
  )
)
