import { createExpoSQLitePersistence } from '@tanstack/expo-db-sqlite-persistence'
import { Effect } from 'effect'
import { openDatabaseSync } from 'expo-sqlite'

import { posthog } from '../analytics/posthog'

export const database = openDatabaseSync('tamery.db')

export const persistence = createExpoSQLitePersistence({
  database,
  schemaMismatchPolicy: 'reset',
})

// WARN(sync): The persistence library's own bookkeeping tables: they stay, or its collections stop loading.
const SYSTEM_TABLES = new Set([
  'collection_registry',
  'persisted_index_registry',
  'applied_tx',
  'collection_version',
  'collection_metadata',
  'leader_term',
  'schema_version',
  'collection_reset_epoch',
])

export const clearDb = Effect.tryPromise({
  catch: (error) => error,
  try: async () => {
    const tables = await database.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    )
    for (const { name } of tables) {
      if (!SYSTEM_TABLES.has(name)) {
        // oxlint-disable-next-line no-await-in-loop -- statements run on a single SQLite connection
        await database.runAsync(`DELETE FROM "${name}"`)
      }
    }
    await database.execAsync('VACUUM')
  },
}).pipe(
  Effect.tapError((failure) =>
    Effect.sync(() => posthog.captureException(failure))
  ),
  Effect.ignore
)
