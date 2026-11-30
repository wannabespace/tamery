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

// WARN: One pool per process for the API and Better Auth. Cloud SQL's db-custom-1-3840 allows 100 connections, 3 reserved: 5 API instances x 8, doubled while a rollout runs both revisions, plus the rotate (8), purge (1) and migrate (1) jobs is 90. One vCPU runs few statements at once, so a bigger pool only queues inside Postgres. A request waits for a client as long as one statement may hold it.
export const db = drizzle({
  connection: {
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 30_000,
    max: 8,
    statement_timeout: 30_000,
  },
  relations,
})

// WARN: An idle client's network error is emitted on the pool; unhandled, it kills the process.
db.$client.on('error', logDriverError)
