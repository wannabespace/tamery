import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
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
    connectionString: env.DATABASE_URL,
    // WARN(engine): Without a bound pg waits forever for a free client, so an exhausted pool would hang requests and /health instead of failing.
    connectionTimeoutMillis: 10_000,
  },
  relations,
})

// WARN(engine): An idle client's network error is emitted on the pool, where unhandled it kills the process.
db.$client.on('error', logDriverError)
