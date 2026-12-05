import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { createServer } from 'node:net'
import path from 'node:path'
import process from 'node:process'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { PostgresPools } from '@tamery/connection/dialects/postgres/pools'
import { getLibpqSslMode } from '@tamery/connection/dialects/postgres/ssl'
import type { Forwarding } from '@tamery/connection/forwarding'
import { forwarding } from '@tamery/connection/forwarding'
import { getDriverConfig } from '@tamery/connection/parse-connection-string'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { silently } from '@tamery/shared/utils'
import { hasErrnoCode } from '@tamery/shared/utils/errno'
import { quoteIdentifier } from '@tamery/sql/identifier'
import { Deferred, Effect, Exit, Redacted } from 'effect'

import { CopyFailed, copyFailed } from './errors'

export interface CopyDatabaseRequest {
  id: string
  scope:
    | { kind: 'database' }
    | { kind: 'tables'; tables: { schema: string; table: string }[] }
  source: string
  target: string
}

type Tool = 'pg_dump' | 'psql'

const BUNDLED_TOOLS = path.join(process.resourcesPath, 'postgres', 'bin')

const POSTGRES_17 = 170_000
// WARN(engine): pg_dump 17+ writes this into every dump's header, and older servers refuse the whole transaction over it.
const TRANSACTION_TIMEOUT = Buffer.from('SET transaction_timeout = 0;')
const HEADER_BYTES = 4096
const COMMIT = Buffer.from('COMMIT;\n')
const KEEPALIVES =
  '--dbname=keepalives_idle=10 keepalives_interval=5 keepalives_count=3'

const listenLocally = Effect.fn(function* listenLocally(tunnel: Forwarding) {
  const server = yield* Effect.acquireRelease(
    Effect.tryPromise({
      catch: copyFailed,
      try: async () => {
        const listening = createServer((local) => {
          void silently(() => pipeline(local, tunnel.socket(), local))
        })
        await once(listening.listen(0, '127.0.0.1'), 'listening')
        return listening
      },
    }),
    (listening) =>
      Effect.sync(() => {
        listening.close()
      })
  )
  return (server.address() as AddressInfo).port
})

/** WARN(race): The app's pool connects first, as it opens the tunnel, asks about unknown host keys and settles the TLS fallback the tools reuse. */
const openEndpoint = Effect.fn(function* openEndpoint(
  connectionString: string
) {
  const { database, host, password, port, searchParams, user } =
    getDriverConfig(connectionString)
  // WARN(security): libpq takes a key passphrase only from a connection string or service file, which would put it in argv or on disk.
  if (searchParams.get('sslpassword')) {
    return yield* new CopyFailed({
      message:
        'Copy database cannot use a client key protected by a passphrase yet.',
    })
  }
  const pools = yield* PostgresPools
  const pool = yield* Effect.scoped(pools.get(connectionString)).pipe(
    Effect.mapError((failure) => copyFailed(Redacted.value(failure.cause)))
  )
  const { rows } = yield* Effect.tryPromise({
    catch: copyFailed,
    try: () =>
      pool.query<{ server_version_num: string }>('SHOW server_version_num'),
  })
  // WARN(engine): pg_control_system() is 9.6+, and a provider may revoke it.
  const identity = yield* Effect.tryPromise({
    catch: copyFailed,
    try: () =>
      pool.query<{ database: string }>(
        "SELECT system_identifier || '/' || current_database() AS database FROM pg_control_system()"
      ),
  }).pipe(
    Effect.map((result) => result.rows[0]?.database ?? null),
    Effect.orElseSucceed(() => null)
  )
  const tunnel = yield* forwarding
    .open(Dialect.Postgres, connectionString)
    .pipe(
      Effect.mapError((failure) => copyFailed(Redacted.value(failure.cause)))
    )
  const localPort = tunnel ? yield* listenLocally(tunnel) : null
  const sslMode = getLibpqSslMode(pool.options.ssl, searchParams.get('sslmode'))
  return {
    database: identity,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([key]) => !key.startsWith('PG'))
      ),
      PGAPPNAME: 'Tamery',
      PGCONNECT_TIMEOUT: '30',
      PGDATABASE: database,
      PGHOST: host,
      // WARN(engine): libpq dials the address and still checks the certificate against the host.
      PGHOSTADDR: localPort ? '127.0.0.1' : undefined,
      PGPASSWORD: password,
      PGPORT: localPort ? String(localPort) : port?.toString(),
      PGSSLCERT: searchParams.get('sslcert') ?? undefined,
      PGSSLKEY: searchParams.get('sslkey') ?? undefined,
      PGSSLMODE: sslMode,
      PGSSLROOTCERT:
        searchParams.get('sslrootcert') ??
        (sslMode === 'verify-full' ? 'system' : undefined),
      PGUSER: user,
    },
    version: Number(rows[0]?.server_version_num),
  }
})

const toolPath = (tool: Tool) =>
  existsSync(BUNDLED_TOOLS) ? path.join(BUNDLED_TOOLS, tool) : tool

// WARN(race): The listeners attach in the same tick as the spawn, as a missing tool emits `error` on the next one and an emitter without a listener throws.
const supervise = <Child extends ChildProcess & { stderr: Readable }>(
  tool: Tool,
  log: (line: string) => void,
  start: () => Child
) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const child = start()
      const done = Deferred.makeUnsafe<undefined, CopyFailed>()
      let lastError: string | null = null
      createInterface({ input: child.stderr }).on('line', (line) => {
        if (/error:/iu.test(line)) {
          lastError = line
        } else if (lastError && line.startsWith('DETAIL:')) {
          lastError = `${lastError}\n${line}`
        }
        log(line)
      })
      child.once('error', (error) => {
        Deferred.doneUnsafe(
          done,
          Exit.fail(
            hasErrnoCode(error, 'ENOENT')
              ? new CopyFailed({
                  message: `${tool} was not found. Install the PostgreSQL client tools to copy databases.`,
                })
              : copyFailed(error)
          )
        )
      })
      child.once('close', (code) => {
        Deferred.doneUnsafe(
          done,
          code === 0
            ? Exit.succeed(undefined)
            : Exit.fail(
                new CopyFailed({
                  message: lastError ?? `${tool} stopped with code ${code}`,
                })
              )
        )
      })
      return { child, done }
    }),
    ({ child }) =>
      Effect.sync(() => {
        child.kill()
      })
  )

const strip = (bytes: Buffer) => {
  const at = bytes.indexOf(TRANSACTION_TIMEOUT)
  return at === -1
    ? bytes
    : Buffer.concat([
        bytes.subarray(0, at),
        bytes.subarray(at + TRANSACTION_TIMEOUT.length),
      ])
}

/** WARN(race): Holds the dump's end until pg_dump exits, so only a complete dump commits and any other end leaves psql's exit to roll it back. */
const commitAfter = (
  dumped: Deferred.Deferred<undefined, CopyFailed>,
  stripHeader: boolean
) => {
  let header: Buffer | null = stripHeader ? Buffer.alloc(0) : null
  return new Transform({
    flush: (done) => {
      Effect.runFork(
        Deferred.await(dumped).pipe(
          Effect.match({
            onFailure: done,
            onSuccess: () =>
              done(
                null,
                header ? Buffer.concat([strip(header), COMMIT]) : COMMIT
              ),
          })
        )
      )
    },
    transform: (chunk: Buffer, _encoding, done) => {
      if (!header) {
        done(null, chunk)
        return
      }
      header = Buffer.concat([header, chunk])
      if (header.length < HEADER_BYTES) {
        done()
        return
      }
      const stripped = strip(header)
      header = null
      done(null, stripped)
    },
  })
}

export const copyDatabase = Effect.fn(function* copyDatabase(
  { scope, source, target }: CopyDatabaseRequest,
  log: (line: string) => void
) {
  const from = yield* openEndpoint(source)
  const to = yield* openEndpoint(target)
  if (from.database !== null && from.database === to.database) {
    return yield* new CopyFailed({
      message:
        'The target is the source database, reached through another connection. Choose another one.',
    })
  }
  const tables = scope.kind === 'tables' ? scope.tables : []
  const dump = yield* supervise('pg_dump', log, () =>
    spawn(
      toolPath('pg_dump'),
      [
        '--clean',
        '--if-exists',
        '--no-owner',
        '--no-privileges',
        '--verbose',
        KEEPALIVES,
        ...tables.map(
          ({ schema, table }) =>
            `--table-and-children=${quoteIdentifier(schema, Dialect.Postgres)}.${quoteIdentifier(table, Dialect.Postgres)}`
        ),
      ],
      { env: from.env, stdio: ['ignore', 'pipe', 'pipe'] }
    )
  )
  const restore = yield* supervise('psql', log, () =>
    spawn(
      toolPath('psql'),
      ['--no-psqlrc', '--quiet', '--set=ON_ERROR_STOP=1', KEEPALIVES],
      { env: to.env, stdio: ['pipe', 'ignore', 'pipe'] }
    )
  )
  restore.child.stdin.write(
    [
      // WARN(engine): Not PGOPTIONS, as PgBouncer refuses the startup `options` parameter.
      'SET tcp_keepalives_idle = 10;',
      'SET tcp_keepalives_interval = 5;',
      'SET tcp_keepalives_count = 3;',
      // WARN(race): After the keepalives, or a rollback resets them and the server keeps a dead client's locks for hours.
      'BEGIN;',
      ...Array.from(
        new Set(tables.map(({ schema }) => schema)),
        (schema) =>
          `CREATE SCHEMA IF NOT EXISTS ${quoteIdentifier(schema, Dialect.Postgres)};`
      ),
      '',
    ].join('\n')
  )
  // WARN(race): Fails fast, as leaving the scope kills the other tool, which could otherwise wait forever on a lock after the restore failed.
  yield* Effect.all(
    [
      Deferred.await(restore.done),
      Deferred.await(dump.done),
      Effect.tryPromise({
        catch: copyFailed,
        try: (signal) =>
          pipeline(
            dump.child.stdout,
            commitAfter(dump.done, to.version < POSTGRES_17),
            restore.child.stdin,
            { signal }
          ),
      }),
    ],
    { concurrency: 'unbounded' }
  )
}, Effect.scoped)
