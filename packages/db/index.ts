import { logDriverError } from '@tamery/shared/sanitize-log'
import { drizzle } from 'drizzle-orm/node-postgres'

import { env } from './env'
import { authRelations } from './schema/auth'
import { chatsRelations } from './schema/chats'
import { connectionsRelations } from './schema/connections'
import { queriesRelations } from './schema/queries'
import { sharesRelations } from './schema/shares'

export const relations = {
  ...authRelations,
  ...chatsRelations,
  ...connectionsRelations,
  ...queriesRelations,
  ...sharesRelations,
}

export const db = drizzle({
  connection: {
    // WARN: Bounds connecting and waiting for a free client alike: past it a query dies instead of queueing behind held transactions.
    connectionTimeoutMillis: 10_000,
    connectionString: env.DATABASE_URL,
    // WARN: The API's only pool (Better Auth and the Effect `Db`, apps/api/platform/db.ts), also api-rotate's. Budget under Cloud SQL's 97 user connections (100 on db-custom-1-3840, infra/data.tf, less 3 superuser slots): 2 revisions in a rollout × 5 api instances (infra/run.tf) × 8 + rotate 8 + purge 1 (sequential) + migrate 1 = 90. A cancel (@tamery/drizzle-effect) briefly takes one more; past the limit it closes the statement's connection instead.
    max: 8,
  },
  relations,
})

// WARN: An idle client's network error is emitted on the pool; unhandled, it kills the process.
db.$client.on('error', logDriverError)
