import { PgClient } from '@effect/sql-pg'
import { relations } from '@tamery/db'
import type { QueryEffectHKTBase } from 'drizzle-orm/effect-core'
import { EffectPgDatabase, effectPgCodecs } from 'drizzle-orm/effect-postgres'
import type { EffectPgQueryResultHKT } from 'drizzle-orm/effect-postgres'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { PgEffectDatabase } from 'drizzle-orm/pg-core/effect'
import { Config, Context, Effect, Layer } from 'effect'

import { DefectSession } from './db-session'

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
  static readonly layer = Layer.effect(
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
  ).pipe(
    Layer.provide(
      PgClient.layerConfig({
        idleTimeout: Config.succeed('10 seconds'),
        url: Config.Redacted('DATABASE_URL'),
      })
    )
  )
}
