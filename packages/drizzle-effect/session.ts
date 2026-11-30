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
import { Client } from 'pg'
import type { Pool, PoolClient, QueryConfig } from 'pg'

export interface Defects extends QueryEffectHKTBase {
  readonly context: never
  readonly error: never
}

const CANCEL_CONNECT_TIMEOUT_MS = 5000

const Connection = Context.Reference<{
  client: PoolClient
  depth: number
  statements: Semaphore.Semaphore
} | null>('@tamery/drizzle-effect/Connection', { defaultValue: () => null })

// WARN: The one place database failures become defects: every query and transaction statement runs through this session.
export class DefectSession<
  TRelations extends AnyRelations,
> extends PgEffectSession<Defects, NodePgQueryResultHKT, TRelations> {
  private readonly pool: Pool
  private readonly onClientError: (error: Error) => void

  constructor(
    pool: Pool,
    dialect: PgDialect,
    onClientError: (error: Error) => void
  ) {
    super(dialect)
    this.pool = pool
    this.onClientError = onClientError
  }

  private send(
    client: PoolClient,
    query: QueryConfig & { rowMode?: 'array' },
    values?: unknown[]
  ) {
    return Effect.suspend(() => {
      const running = client.query(query, values)
      return Effect.tryPromise({
        catch: (error) => error,
        try: () => running,
      }).pipe(
        Effect.onInterrupt(() =>
          Effect.promise(() => this.cancel(client, running))
        )
      )
    })
  }

  // WARN: pg cannot abort a sent statement. A separate connection outside the pool cancels it, so an exhausted pool cannot deadlock the cancel; when that connection fails (max_connections reached, network) the statement's connection is closed instead. Either way the statement settles before the connection is reused.
  private async cancel(client: PoolClient, running: Promise<unknown>) {
    const canceller = new Client({
      ...this.pool.options,
      connectionTimeoutMillis: CANCEL_CONNECT_TIMEOUT_MS,
    })
    canceller.on('error', this.onClientError)
    await canceller
      .connect()
      .then(() =>
        canceller.query('SELECT pg_cancel_backend($1)', [
          // WARN: Cast: @types/pg omits the pid pg reads from BackendKeyData. It is the server's pid only on a direct connection: behind a pooler (PgBouncer, Cloud SQL Managed Connection Pooling) it would cancel another session; read `pg_backend_pid()` then.
          (client as PoolClient & { processID: number }).processID,
        ])
      )
      .catch((error: Error) => {
        this.onClientError(error)
        return client.end()
      })
      .finally(() => canceller.end())
    await Promise.allSettled([running])
  }

  private withClient<A, E, R>(
    use: (client: PoolClient) => Effect.Effect<A, E, R>
  ) {
    return Effect.andThen(Connection, (connection) =>
      connection
        ? use(connection.client).pipe(
            Semaphore.withPermit(connection.statements)
          )
        : Effect.acquireUseRelease(
            Effect.promise(async () => {
              const client = await this.pool.connect()
              client.on('error', this.onClientError)
              return client
            }),
            use,
            (client) =>
              Effect.sync(() => {
                client.off('error', this.onClientError)
                // WARN: A connection left inside a transaction (a failed ROLLBACK) is destroyed, never pooled.
                client.release(client.getTransactionStatus() !== 'I')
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

  // WARN: `run` gets no transaction handle: a query on the database joins the ambient `Connection`, a nested call is a savepoint. Statements on one connection run one at a time (`statements`): a nested transaction holds its parent's turn until it ends.
  override transaction<A, E, R>(
    run: (...tx: never[]) => Effect.Effect<A, E, R>
  ) {
    return Effect.andThen(Connection, (connection) => {
      const depth = connection?.depth ?? 0
      const [begin, commit, rollback] = connection
        ? [
            `SAVEPOINT sp${depth}`,
            `RELEASE SAVEPOINT sp${depth}`,
            `ROLLBACK TO SAVEPOINT sp${depth}`,
          ]
        : ['BEGIN', 'COMMIT', 'ROLLBACK']
      return this.withClient((client) =>
        Effect.andThen(Semaphore.make(1), (statements) =>
          Effect.andThen(
            Effect.orDie(this.send(client, { text: begin })),
            run()
          ).pipe(
            Effect.provideService(Connection, {
              client,
              depth: depth + 1,
              statements,
            }),
            // WARN: COMMIT of an aborted transaction answers ROLLBACK without an error. A failed ROLLBACK is dropped: the transaction stays aborted, so its COMMIT dies, and a connection not idle is destroyed on release.
            Effect.onExit((exit) =>
              Exit.isSuccess(exit)
                ? this.send(client, { text: commit }).pipe(
                    Effect.filterOrFail(
                      (result) => result.command !== 'ROLLBACK',
                      () => new Error('COMMIT rolled the transaction back')
                    ),
                    Effect.orDie
                  )
                : Effect.ignore(this.send(client, { text: rollback }))
            )
          )
        )
      )
    })
  }
}
