import type { AnyRelations } from 'drizzle-orm'
import { nodePgCodecs } from 'drizzle-orm/node-postgres'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import { PgDialect } from 'drizzle-orm/pg-core'
import { PgEffectDatabase } from 'drizzle-orm/pg-core/effect'
import type { Effect } from 'effect'
import type { Pool } from 'pg'

import { DefectSession } from './session'
import type { Defects } from './session'

export { databaseError, isLockTimeout } from './errors'
export type { Defects } from './session'

export type Database<TRelations extends AnyRelations> = Omit<
  PgEffectDatabase<Defects, NodePgQueryResultHKT, TRelations>,
  '_' | 'transaction'
> & {
  readonly transaction: <A, E, R>(
    run: () => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>
}

export const drizzle = <TRelations extends AnyRelations>({
  client,
  onClientError,
  relations,
}: {
  client: Pool
  onClientError: (error: Error) => void
  relations: TRelations
}) => {
  const dialect = new PgDialect({ codecs: nodePgCodecs })
  // WARN: Retyped, not converted: `DefectSession` turns every failure into a defect, which drizzle's own transaction type cannot express.
  return new PgEffectDatabase(
    dialect,
    new DefectSession(client, dialect, onClientError),
    relations
  ) as unknown as Database<TRelations>
}
