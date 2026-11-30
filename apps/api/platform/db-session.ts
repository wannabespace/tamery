import type { relations } from '@tamery/db'
import type { Query } from 'drizzle-orm'
import { EffectPgSession } from 'drizzle-orm/effect-postgres'
import type {
  EffectPgQueryResultHKT,
  EffectPgTransaction,
} from 'drizzle-orm/effect-postgres'
import type {
  PgTransactionConfig,
  PreparedQueryConfig,
} from 'drizzle-orm/pg-core'
import { Effect } from 'effect'
import { isSqlError } from 'effect/sql/SqlError'

type Relations = typeof relations

// WARN: The one place database failures become defects: every query and transaction statement runs through these two methods.
export class DefectSession extends EffectPgSession<
  EffectPgQueryResultHKT,
  Relations
> {
  override prepareQuery<T extends PreparedQueryConfig = PreparedQueryConfig>(
    query: Query,
    mode: 'arrays' | 'call' | 'objects' | 'raw',
    name: string | boolean,
    mapper?: (rows: unknown[]) => unknown
  ) {
    const prepared = super.prepareQuery<T>(query, mode, name, mapper)
    const execute = prepared.execute.bind(prepared)
    prepared.execute = (values) => Effect.orDie(execute(values))
    return prepared
  }

  override transaction<A, E, R>(
    run: (
      tx: EffectPgTransaction<EffectPgQueryResultHKT, Relations>
    ) => Effect.Effect<A, E, R>,
    config?: PgTransactionConfig
  ) {
    return super
      .transaction(run, config)
      .pipe(Effect.catchIf(isSqlError, Effect.die))
  }
}
