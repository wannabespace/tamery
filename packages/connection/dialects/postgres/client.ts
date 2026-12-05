import { createRequire } from 'node:module'

import { Dialect } from '@tamery/shared/enums/connection-type'
import { parseJson } from '@tamery/shared/format/value-text'
import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
import { Effect, Redacted } from 'effect'
import type { ClientConfig, PoolConfig } from 'pg'
import type * as PgModule from 'pg'

import { toDriverError } from '../../errors/to-driver-error'
import { forwarding } from '../../forwarding'
import { getDriverConfig } from '../../parse-connection-string'
import { driverCall } from '../../queries/driver'
import { readSSLFiles } from '../../read-ssl-files'
import { defaultSSLConfig, parseSSLConfig } from './ssl'

export const pg = createRequire(import.meta.url)('pg') as typeof PgModule

const POINT_OID = 600
// oxlint-disable-next-line ts/no-inferrable-types -- widened: `TypeId` rejects a literal OID missing from builtins
const TEXT_ARRAY_OID: number = 1009
const asTextArray = pg.types.getTypeParser(TEXT_ARRAY_OID)

// WARN(engine): Edited cells write this text back verbatim; the default parsers return values Postgres can't re-parse.
const OIDS_KEPT_AS_POSTGRES_TEXT: [oid: number, arrayOid: number][] = [
  [pg.types.builtins.BYTEA, 1001],
  [pg.types.builtins.CIRCLE, 719],
  [pg.types.builtins.DATE, 1182],
  [pg.types.builtins.INTERVAL, 1187],
  [POINT_OID, 1017],
  [pg.types.builtins.TIME, 1183],
  [pg.types.builtins.TIMESTAMP, 1115],
  [pg.types.builtins.TIMESTAMPTZ, 1185],
  [pg.types.builtins.TIMETZ, 1270],
]

for (const [oid, arrayOid] of OIDS_KEPT_AS_POSTGRES_TEXT) {
  pg.types.setTypeParser(oid, (value: string) => value)
  pg.types.setTypeParser(arrayOid, asTextArray)
}

pg.types.setTypeParser(pg.types.builtins.JSON, parseJson)
pg.types.setTypeParser(pg.types.builtins.JSONB, parseJson)

// WARN(engine): pg's json[] parser rounds past 2^53; a SQL NULL element, more dimensions or set bounds stay Postgres text: an edit writes back a 1-D json[].
const parseJsonArray = (value: string) => {
  const entries: unknown[] = asTextArray(value)
  return value.startsWith('{') &&
    entries.every((entry) => typeof entry === 'string')
    ? entries.map((entry) => parseJson(entry as string))
    : value
}

// oxlint-disable-next-line ts/no-inferrable-types -- widened: `TypeId` rejects json[] and jsonb[], missing from builtins
const JSON_ARRAY_OIDS: number[] = [199, 3807]

for (const oid of JSON_ARRAY_OIDS) {
  pg.types.setTypeParser(oid, parseJsonArray)
}

// WARN(engine): pg-pool's `connectionTimeoutMillis` also times the pool wait, so it sits on the client, and pg-pool hides `password` from a spread.
export class TimedClient extends pg.Client {
  constructor(config?: ClientConfig) {
    super({
      ...config,
      connectionTimeoutMillis: 30_000,
      password: config?.password,
    })
  }
}

const connect = (options: PoolConfig) =>
  driverCall(Dialect.Postgres, async () => {
    const pool = new pg.Pool(options)
    pool.on('error', logDriverError)
    // WARN(engine): A pool whose probe failed is ended here: only the returned one is released, and a dropped one keeps its socket (and SSH channel).
    await pool.query('SELECT 1').catch(async (error: unknown) => {
      await Promise.allSettled([pool.end()])
      throw error
    })
    return pool
  })

const refusesTls = (error: unknown) =>
  error instanceof Error &&
  error.message === 'The server does not support SSL connections'

const openPool = Effect.fn(function* openPool(connectionString: string) {
  const { password, searchParams, ...config } =
    getDriverConfig(connectionString)
  const { ssl, tls } = yield* Effect.try({
    catch: (cause) => toDriverError(Dialect.Postgres, cause),
    try: () => {
      const parsed = parseSSLConfig(searchParams)
      return {
        ssl: parsed,
        tls:
          typeof parsed === 'object'
            ? readSSLFiles(parsed)
            : (parsed ?? defaultSSLConfig),
      }
    },
  })
  const tunnel = yield* forwarding.open(Dialect.Postgres, connectionString)
  const conf: PoolConfig = {
    ...config,
    ...(tunnel && { stream: tunnel.socket }),
    Client: TimedClient,
    max: 1,
    // WARN(security): Only a function keeps pg from falling back to `PGPASSWORD` and `~/.pgpass`, which would send the stored password to whatever host the string names.
    password: () => password ?? '',
    // WARN(engine): A database can default this off, making `\'` close a string: `readsOnly`, the tokenizer and Kysely's `sql.lit` assume it is on.
    options: '-c standard_conforming_strings=on',
    ssl: tls,
  }

  const retriesWithoutTls = ssl === undefined && (tunnel?.encrypted ?? true)
  return yield* connect(conf).pipe(
    Effect.catchIf(
      (error) => retriesWithoutTls && refusesTls(Redacted.value(error.cause)),
      () => connect({ ...conf, ssl: false })
    )
  )
})

export const acquirePool = (connectionString: string) =>
  Effect.acquireRelease(openPool(connectionString), (pool) =>
    Effect.orDie(driverCall(Dialect.Postgres, () => pool.end()))
  )
