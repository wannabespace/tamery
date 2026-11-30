import type { relations } from '@tamery/db'
import { logDriverError } from '@tamery/shared/sanitize-log'
import type { Query } from 'drizzle-orm'
import type { QueryEffectHKTBase } from 'drizzle-orm/effect-core'
import { nodePgRawTextTypes } from 'drizzle-orm/node-postgres'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDialect, PreparedQueryConfig } from 'drizzle-orm/pg-core'
import {
  PgEffectPreparedQuery,
  PgEffectSession,
} from 'drizzle-orm/pg-core/effect'
import { Context, Effect, Exit } from 'effect'
import { Client } from 'pg'
import type { Pool, PoolClient, QueryConfig } from 'pg'

export interface Defects extends QueryEffectHKTBase {
  readonly context: never
  readonly error: never
}

const Connection = Context.Reference<{
  client: PoolClient
  depth: number
} | null>('platform/db/Connection', { defaultValue: () => null })

// WARN: The one place database failures become defects: every query and transaction statement runs through this session.
export class DefectSession extends PgEffectSession<
  Defects,
  NodePgQueryResultHKT,
  typeof relations
> {
  private readonly pool: Pool

  constructor(pool: Pool, dialect: PgDialect) {
    super(dialect)
    this.pool = pool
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
        // WARN: pg cannot abort a sent statement: a separate connection cancels it, then the interruption waits for it to settle, so the connection returns idle.
        Effect.onInterrupt(() =>
          Effect.promise(async () => {
            const canceller = new Client(this.pool.options)
            await canceller
              .connect()
              .then(() =>
                canceller.query('SELECT pg_cancel_backend($1)', [
                  // WARN: Cast: @types/pg omits the backend pid pg reads from the server's BackendKeyData.
                  (client as PoolClient & { processID: number }).processID,
                ])
              )
              .finally(() => canceller.end())
              .catch(logDriverError)
            await Promise.allSettled([running])
          })
        )
      )
    })
  }

  private withClient<A, E, R>(
    use: (client: PoolClient) => Effect.Effect<A, E, R>
  ) {
    return Effect.andThen(Connection, (connection) =>
      connection
        ? use(connection.client)
        : Effect.acquireUseRelease(
            Effect.promise(async () => {
              const client = await this.pool.connect()
              client.on('error', logDriverError)
              return client
            }),
            use,
            (client) =>
              Effect.sync(() => {
                client.off('error', logDriverError)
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

  // WARN: `run` gets no transaction handle: a query on `db` joins the ambient `Connection`, a nested call is a savepoint.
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
        Effect.andThen(
          Effect.orDie(this.send(client, { text: begin })),
          run()
        ).pipe(
          Effect.provideService(Connection, { client, depth: depth + 1 }),
          Effect.onExit((exit) =>
            this.send(client, {
              text: Exit.isSuccess(exit) ? commit : rollback,
            }).pipe(
              // WARN: COMMIT of an aborted transaction answers ROLLBACK without an error.
              Effect.filterOrFail(
                (result) =>
                  result.command !== 'ROLLBACK' || !Exit.isSuccess(exit),
                () => new Error('COMMIT rolled the transaction back')
              ),
              Effect.orDie
            )
          )
        )
      )
    })
  }
}
