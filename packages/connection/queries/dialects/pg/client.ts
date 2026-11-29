import { createRequire } from 'node:module'

import { logDriverError } from '@tamery/shared/sanitize-log'
import { Result } from 'better-result'
import { memoize } from 'memoza'
import type { ClientConfig, PoolConfig } from 'pg'
import type * as PgModule from 'pg'

import { forwarding } from '../../../forwarding'
import { getDriverConfig } from '../../../parse-connection-string'
import { readSSLFiles } from '../../../read-ssl-files'
import { defaultSSLConfig, parseSSLConfig } from '../../../ssl/pg'

export const pg = createRequire(import.meta.url)('pg') as typeof PgModule

const POINT_OID = 600
// oxlint-disable-next-line ts/no-inferrable-types -- widened: `TypeId` rejects a literal OID missing from builtins
const TEXT_ARRAY_OID: number = 1009
const asTextArray = pg.types.getTypeParser(TEXT_ARRAY_OID)

// oxlint-disable-next-line tamery/no-comments
// Edited cells write this text back verbatim; the default parsers return values Postgres can't re-parse.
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

// oxlint-disable-next-line tamery/no-comments
// pg-pool's `connectionTimeoutMillis` also times the wait for the pooled client, so it is set on the client; pg-pool makes `password` non-enumerable, so a spread drops it.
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
  Result.tryPromise({
    catch: (error) => error,
    try: async () => {
      const pool = new pg.Pool(options)
      pool.on('error', logDriverError)
      await pool.query('SELECT 1')
      return pool
    },
  })

// oxlint-disable-next-line tamery/no-comments
// pg gives this refusal no code, only the message.
const refusesTls = (error: unknown) =>
  error instanceof Error &&
  error.message === 'The server does not support SSL connections'

export const getPool = memoize(async (connectionString: string) => {
  const { password, searchParams, ...config } =
    getDriverConfig(connectionString)
  const ssl = parseSSLConfig(searchParams)
  const tunnel = await forwarding.of(connectionString)
  const conf: PoolConfig = {
    ...config,
    ...(tunnel && { stream: tunnel.socket }),
    Client: TimedClient,
    max: 1,
    // oxlint-disable-next-line tamery/no-comments
    // Security: only a function keeps pg from falling back to `PGPASSWORD` and `~/.pgpass`, which would send the stored password to whatever host the string names.
    password: () => password ?? '',
    // oxlint-disable-next-line tamery/no-comments
    // A database can default this off, making `\'` close a string: `readsOnly`, the tokenizer and Kysely's `sql.lit` assume it is on.
    options: '-c standard_conforming_strings=on',
    ssl:
      typeof ssl === 'object' ? readSSLFiles(ssl) : (ssl ?? defaultSSLConfig),
  }

  const secure = await connect(conf)
  const result =
    ssl === undefined &&
    (tunnel?.encrypted ?? true) &&
    secure.isErr() &&
    refusesTls(secure.error)
      ? await connect({ ...conf, ssl: false })
      : secure

  if (result.isErr()) {
    throw result.error
  }
  return result.value
})
