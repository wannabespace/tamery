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
  // WARN: Sized with the api's Effect pool (apps/api/platform/db.ts) to 10 connections per instance.
  connection: { connectionString: env.DATABASE_URL, max: 3 },
  relations,
})

// WARN: An idle client's network error is emitted on the pool; unhandled, it kills the process.
db.$client.on('error', logDriverError)
