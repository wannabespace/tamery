import type { AnyRelations, Query } from 'drizzle-orm'
import type { QueryEffectHKTBase } from 'drizzle-orm/effect-core'
import { nodePgRawTextTypes } from 'drizzle-orm/node-postgres'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDialect, PreparedQueryConfig } from 'drizzle-orm/pg-core'
import {
  PgEffectPreparedQuery,
  PgEffectSession,
} from 'drizzle-orm/pg-core/effect'
import { Context, Effect, Exit, Semaphore } from 'effect'
import { Connection, DatabaseError } from 'pg'
import type { Pool, PoolClient, QueryConfig } from 'pg'

export interface Defects extends QueryEffectHKTBase {
  readonly context: never
  readonly error: never
}

const QUERY_CANCELED = '57014'
const DEFAULT_SETTLE_TIMEOUT_MS = 5000

// WARN: Cast: @types/pg omits what pg reads from BackendKeyData and the startup settings, and the Connection methods behind its startup and cancel.
type Backend = PoolClient & {
  processID: number
  secretKey: number
  sslNegotiation: 'direct' | 'postgres'
}
type CancelConnection = Connection & {
  cancel: (processID: number, secretKey: number) => void
  connect: (portOrPath: number | string, host?: string) => void
  requestSsl: () => void
}

interface Level {
  client: Backend
  open: boolean
  statements: Semaphore.Semaphore
}

let sessions = 0

// WARN: The one place database failures become defects: every query and transaction statement runs through this session.
export class DefectSession<
  TRelations extends AnyRelations,
> extends PgEffectSession<Defects, NodePgQueryResultHKT, TRelations> {
  private readonly pool: Pool
  private readonly settleTimeout: number
  // WARN: One per session: a query on another database must never join this one's transaction.
  private readonly level: Context.Reference<Level | null>

  constructor(pool: Pool, dialect: PgDialect) {
    super(dialect)
    this.pool = pool
    this.settleTimeout =
      pool.options.connectionTimeoutMillis || DEFAULT_SETTLE_TIMEOUT_MS
    sessions += 1
    this.level = Context.Reference<Level | null>(
      `drizzle-effect/Level/${sessions}`,
      { defaultValue: () => null }
    )
  }

  // WARN: pg-pool listens to a client's 'error' only while it is idle: unhandled on a borrowed one, it kills the process. Re-emitted on the pool, where pg reports idle clients' errors.
  private readonly report = (error: Error, client: Backend) => {
    this.pool.emit('error', error, client)
  }

  private send(
    client: Backend,
    query: QueryConfig & { rowMode?: 'array' },
    values?: unknown[]
  ) {
    return Effect.uninterruptibleMask((restore) =>
      Effect.suspend(() => {
        const running = client.query(query, values)
        return restore(
          Effect.tryPromise({
            // WARN: Cast: pg rejects only with an Error.
            catch: (error) => error as Error,
            try: () => running,
          })
        ).pipe(
          Effect.onInterrupt(() =>
            Effect.promise(() => this.cancel(client, running))
          )
        )
      })
    )
  }

  // WARN: A transaction's last statement runs in a finalizer no interruption reaches: past the timeout its connection is destroyed and the outcome is unknown.
  private finish(client: Backend, text: string) {
    return Effect.tryPromise({
      catch: (error) => error as Error,
      try: () => this.settle(client, client.query(text)),
    })
  }

  private settle<T>(client: Backend, running: Promise<T>) {
    const timer = setTimeout(
      () => client.connection.stream.destroy(),
      this.settleTimeout
    )
    return running.finally(() => clearTimeout(timer))
  }

  // WARN: pg cannot abort a sent statement. A CancelRequest (the session's key: no login, no connection slot) stops it. The connection is kept only when the statement fails with query_canceled and the server then closes the cancel's socket, which it does only after signalling the backend (a pooler in between must also close it only after forwarding): a statement_timeout or another cancel may have ended the statement first, and a signal still in flight would stop the next borrower's statement, while one that reaches an idle backend is dropped. A cancel that fails destroys the connection at once; a statement that finished first, or outlives the timeout, is destroyed too (the latter cut off with its result unknown, its backend running on until it notices).
  private async cancel(client: Backend, running: Promise<unknown>) {
    const delivered = this.requestCancel(client).then((sent) => {
      if (!sent) {
        client.connection.stream.destroy()
      }
      return sent
    })
    const outcome = await this.settle(client, running)
      .then(() => null)
      .catch((error: unknown) => error)
    const cancelled =
      outcome instanceof DatabaseError && outcome.code === QUERY_CANCELED
    if (!(cancelled && (await delivered))) {
      client.connection.stream.destroy()
    }
  }

  // WARN: Opens the socket as pg's Client.connect does (unix socket path, the pool's `stream`, TLS negotiation); keep them in sync on a pg upgrade. pg's Connection reads `sslNegotiation`, not the `sslnegotiation` @types/pg names, hence the untyped config object.
  private requestCancel(client: Backend) {
    const { host, port, processID, secretKey, ssl, sslNegotiation } = client
    const { promise, resolve } = Promise.withResolvers<boolean>()
    const config = { ssl, sslNegotiation, stream: this.pool.options.stream }
    const connection = new Connection(config) as CancelConnection
    let failed = false
    const fail = () => {
      failed = true
      connection.stream.destroy()
    }
    const send = () => connection.cancel(processID, secretKey)
    const timer = setTimeout(fail, this.settleTimeout)
    connection.on('error', (error: Error) => {
      this.report(error, client)
      fail()
    })
    connection.once('end', () => {
      clearTimeout(timer)
      resolve(!failed)
    })
    if (!ssl) {
      connection.once('connect', send)
    } else if (sslNegotiation !== 'direct') {
      connection.once('connect', () => connection.requestSsl())
    }
    connection.once('sslconnect', send)
    if (host.startsWith('/')) {
      connection.connect(`${host}/.s.PGSQL.${port}`)
    } else {
      connection.connect(port, host)
    }
    return promise
  }

  private withClient<A, E, R>(
    use: (client: Backend) => Effect.Effect<A, E, R>
  ) {
    return Effect.andThen(this.level, (level) =>
      level
        ? Effect.suspend(() =>
            level.open
              ? use(level.client)
              : Effect.die(new Error('The transaction already ended'))
          ).pipe(Semaphore.withPermit(level.statements))
        : Effect.acquireUseRelease(
            Effect.promise(async () => {
              const client = (await this.pool.connect()) as Backend
              const onError = (error: Error) => this.report(error, client)
              client.on('error', onError)
              return { client, onError }
            }),
            ({ client }) => use(client),
            ({ client, onError }) =>
              Effect.sync(() => {
                client.off('error', onError)
                // WARN: A connection cut off or left inside a transaction is destroyed, never pooled.
                client.release(
                  client.connection.stream.destroyed ||
                    client.getTransactionStatus() !== 'I'
                )
              })
          )
    )
  }

  override prepareQuery<T extends PreparedQueryConfig = PreparedQueryConfig>(
    query: Query,
    mode: 'arrays' | 'call' | 'objects' | 'raw',
    _name: string | boolean,
    mapper?: (rows: unknown[]) => unknown
  ) {
    const prepared = new PgEffectPreparedQuery<T, Defects>(
      (values) =>
        this.withClient((client) =>
          this.send(
            client,
            {
              rowMode: mode === 'arrays' ? 'array' : undefined,
              text: query.sql,
              types: mapper && mode !== 'call' ? nodePgRawTextTypes : undefined,
            },
            values
          )
        ).pipe(Effect.map((result) => (mode === 'raw' ? result : result.rows))),
      query,
      mapper,
      mode,
      { logQuery: () => Effect.void },
      undefined
    )
    const execute = prepared.execute.bind(prepared)
    prepared.execute = (values) => Effect.orDie(execute(values))
    return prepared
  }

  // WARN: \`run\` gets no transaction handle: a query on the database joins the ambient level, a nested call is a savepoint. Statements on one connection run one at a time (\`statements\`): a nested transaction holds its parent's turn until it ends, so savepoints stay a stack and share one name. A level closes under its own turn: a fiber that outlives it dies instead of reaching a connection another borrower may hold.
  override transaction<A, E, R>(
    run: (...tx: never[]) => Effect.Effect<A, E, R>
  ) {
    return Effect.andThen(this.level, (parent) => {
      const [begin, commit, rollback] = parent
        ? [
            'SAVEPOINT sp',
            'RELEASE SAVEPOINT sp',
            'ROLLBACK TO SAVEPOINT sp; RELEASE SAVEPOINT sp',
          ]
        : ['BEGIN', 'COMMIT', 'ROLLBACK']
      return this.withClient((client) =>
        Effect.andThen(Semaphore.make(1), (statements) => {
          const level = { client, open: true, statements }
          const report = (error: Error) =>
            Effect.sync(() => this.report(error, client))
          const rolledBack = this.finish(client, rollback).pipe(
            Effect.catch(report)
          )
          return Effect.andThen(
            Effect.orDie(this.send(client, { text: begin })),
            run()
          ).pipe(
            Effect.provideService(this.level, level),
            // WARN: COMMIT of an aborted transaction answers ROLLBACK without an error, and a failed RELEASE leaves the outer transaction aborted: both roll back and die. A failed ROLLBACK is reported, and its connection, not idle, is destroyed on release.
            Effect.onExit((exit) =>
              Effect.andThen(
                statements.withPermit(
                  Effect.sync(() => {
                    level.open = false
                  })
                ),
                Exit.isSuccess(exit)
                  ? this.finish(client, commit).pipe(
                      Effect.filterOrFail(
                        (result) => result.command !== 'ROLLBACK',
                        () => new Error('COMMIT rolled the transaction back')
                      ),
                      Effect.tapError(() => rolledBack),
                      Effect.orDie
                    )
                  : rolledBack
              )
            )
          )
        })
      )
    })
  }
}
