import { createExpoSQLitePersistence } from '@tanstack/expo-db-sqlite-persistence'
import { Effect, Redacted } from 'effect'
import { openDatabaseSync } from 'expo-sqlite'

import { posthog } from '../analytics/posthog'
import { LocalDataNotErased } from './errors'

export const database = openDatabaseSync('tamery.db')

export const persistence = createExpoSQLitePersistence({
  database,
  schemaMismatchPolicy: 'reset',
})

const ERASE_FAILED =
  "Tamery couldn't erase this iPhone's copy of your workspace. It tries again the next time Tamery opens."

// WARN(sync): Wipe only the tables the library registers for collections: its bookkeeping tables stay, or its collections stop loading.
export const clearDb = Effect.tryPromise({
  catch: (cause) =>
    new LocalDataNotErased({
      cause: Redacted.make(cause),
      message: ERASE_FAILED,
    }),
  try: async () => {
    const registry = await database.getFirstAsync(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'collection_registry'"
    )
    if (!registry) {
      return
    }
    const tables = await database.getAllAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (
         SELECT table_name FROM collection_registry
         UNION ALL SELECT tombstone_table_name FROM collection_registry
       )`
    )
    for (const { name } of tables) {
      // oxlint-disable-next-line no-await-in-loop -- statements run on a single SQLite connection
      await database.runAsync(`DELETE FROM "${name}"`)
    }
    await database.execAsync('VACUUM')
  },
}).pipe(
  Effect.tapError((failure) =>
    Effect.sync(() => posthog.captureException(Redacted.value(failure.cause)))
  )
)
