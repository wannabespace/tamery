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
  // WARN: The API's only pool: Better Auth and the Effect `Db` (apps/api/platform/db.ts) share it. max × api max instances (infra/run.tf) plus jobs and a rollout's old revision must stay under Cloud SQL's max_connections (100 on db-custom-1-3840, infra/data.tf).
  connection: { connectionString: env.DATABASE_URL, max: 10 },
  relations,
})

// WARN: An idle client's network error is emitted on the pool; unhandled, it kills the process.
db.$client.on('error', logDriverError)
