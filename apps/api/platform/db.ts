import { PgClient } from '@effect/sql-pg'
import { relations } from '@tamery/db'
import type { QueryEffectHKTBase } from 'drizzle-orm/effect-core'
import { EffectPgDatabase, effectPgCodecs } from 'drizzle-orm/effect-postgres'
import type { EffectPgQueryResultHKT } from 'drizzle-orm/effect-postgres'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { PgEffectDatabase } from 'drizzle-orm/pg-core/effect'
import { Config, Context, Effect, Layer, Redacted } from 'effect'

import { DefectSession } from './db-session'
import { getDbConnection } from './db-tls'

export interface Defects extends QueryEffectHKTBase {
  readonly context: never
  readonly error: never
}

type Database = Omit<
  PgEffectDatabase<Defects, EffectPgQueryResultHKT, typeof relations>,
  'transaction'
> & {
  readonly transaction: <A, E, R>(
    run: () => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>
}

export class Db extends Context.Service<Db, Database>()('platform/Db') {
  static readonly fromPgClient = Layer.effect(
    this,
    PgClient.PgClient.pipe(
      Effect.map((client) => {
        const dialect = new PgDialect({ codecs: effectPgCodecs })
        // WARN: Retyped, not converted: `DefectSession` turns every failure into a defect, which drizzle's own types cannot express.
        return new EffectPgDatabase(
          dialect,
          new DefectSession(client, dialect, relations, {
            logger: { logQuery: () => Effect.void },
          }),
          relations
        ) as unknown as Database
      })
    )
  )

  static readonly layer = this.fromPgClient.pipe(
    Layer.provide(
      Layer.unwrap(
        Effect.gen(function* connect() {
          const databaseUrl = yield* Config.Redacted('DATABASE_URL')
          const { ssl, url } = yield* Effect.try(() =>
            getDbConnection(Redacted.value(databaseUrl))
          )
          return PgClient.layer({
            idleTimeout: '10 seconds',
            // WARN: With @tamery/db's pool (3) this is 10 per api instance; × max instances (infra/run.tf) plus jobs must stay under Cloud SQL's max_connections (100 on db-custom-1-3840, infra/data.tf).
            maxConnections: 7,
            ssl,
            url: Redacted.make(url),
          })
        })
      )
    )
  )
}
