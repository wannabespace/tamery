import { createRequire } from 'node:module'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { parseJson } from '@tamery/shared/value-text'
import { Context, Effect, Redacted } from 'effect'
import type { PoolOptions, TypeCast } from 'mysql2'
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

const INTEGER_TEXT = /^-?\d+$/u

const jsonCast =
  (parse: (text: string) => unknown): TypeCast =>
  (field, next) => {
    if (field.type !== 'JSON') {
      return next()
    }
    const text = field.string('utf-8')
    return text === null ? null : parse(text)
  }

// WARN(engine): With `supportBigNumbers`, mysql2 turns a JSON integer past 2^53 into a string; `parseJson` keeps it a bigint.
export const typeCast = jsonCast((text) => parseJson(text))

/** WARN(contract): Clients from before Effect RPC got mysql2's JSON: a bigint only from plain digits, so a DECIMAL or double past 2^53 rounds. */
export const legacyTypeCast = jsonCast((text) =>
  parseJson(text, (source) => (INTEGER_TEXT.test(source) ? source : null))
)

export const LegacyMysqlJson = Context.Reference<boolean>(
  'connection/LegacyMysqlJson',
  { defaultValue: () => false }
)

const connect = (conf: PoolOptions) =>
  driverCall(Dialect.MySQL, async () => {
    const pool = mysql2.createPool(conf)
    // WARN(engine): A pool whose probe failed is ended here: only the returned one is released, and a dropped one keeps its socket (and SSH channel).
    await pool.query('SELECT 1').catch(async (error: unknown) => {
      await Promise.allSettled([pool.end()])
      throw error
    })
    return { conf, pool }
  })

const refusesTls = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  error.code === 'HANDSHAKE_NO_SSL_SUPPORT'

const openPool = Effect.fn(function* openPool(connectionString: string) {
  const { searchParams, ...config } = getDriverConfig(connectionString)
  const { ssl, tls } = yield* Effect.try({
    catch: (cause) => toDriverError(Dialect.MySQL, cause),
    try: () => {
      const parsed = parseSSLConfig(searchParams)
      return {
        ssl: parsed,
        tls:
          parsed === false
            ? undefined
            : readSSLFiles(parsed ?? defaultSSLConfig),
      }
    },
  })
  const tunnel = yield* forwarding.open(Dialect.MySQL, connectionString)
  const conf: PoolOptions = {
    ...config,
    // WARN(engine): mysql2 keeps an idle connection forever by default, holding the tunnel's SSH session open.
    ...(tunnel && { maxIdle: 0, stream: tunnel.socket }),
    connectionLimit: 1,
    dateStrings: true,
    supportBigNumbers: true,
    typeCast,
    ...(tls && { ssl: tls }),
  }

  const retriesWithoutTls = ssl === undefined && (tunnel?.encrypted ?? true)
  return yield* connect(conf).pipe(
    Effect.catchIf(
      (error) => retriesWithoutTls && refusesTls(Redacted.value(error.cause)),
      () => connect({ ...conf, ssl: undefined })
    )
  )
})

export const makePools = perConnection((connectionString) =>
  Effect.acquireRelease(openPool(connectionString), ({ pool }) =>
    Effect.orDie(driverCall(Dialect.MySQL, () => pool.end()))
  )
)
