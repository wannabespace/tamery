import { db, relations } from '@tamery/db'
import { nodePgCodecs } from 'drizzle-orm/node-postgres'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import { PgDialect } from 'drizzle-orm/pg-core'
import { PgEffectDatabase } from 'drizzle-orm/pg-core/effect'
import { Context, Layer } from 'effect'
import type { Effect } from 'effect'

import { DefectSession } from './db-session'
import type { Defects } from './db-session'

type Database = Omit<
  PgEffectDatabase<Defects, NodePgQueryResultHKT, typeof relations>,
  'transaction'
> & {
  readonly transaction: <A, E, R>(
    run: () => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>
}

export class Db extends Context.Service<Db, Database>()('platform/Db') {
  static readonly layer = Layer.sync(this, () => {
    const dialect = new PgDialect({ codecs: nodePgCodecs })
    // WARN: Retyped, not converted: `DefectSession` turns every failure into a defect, which drizzle's own transaction type cannot express.
    return new PgEffectDatabase(
      dialect,
      new DefectSession(db.$client, dialect),
      relations
    ) as unknown as Database
  })
}
