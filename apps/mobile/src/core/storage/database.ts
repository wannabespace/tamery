import { deleteCollectionRows } from '@tamery/shared/sync'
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

export const clearDb = Effect.tryPromise({
  catch: (cause) =>
    new LocalDataNotErased({
      cause: Redacted.make(cause),
      message: ERASE_FAILED,
    }),
  try: async () => {
    await deleteCollectionRows({
      all: (sql) => database.getAllAsync<{ name: string }>(sql),
      run: (sql) => database.runAsync(sql),
    })
    await database.execAsync('VACUUM')
  },
}).pipe(
  Effect.tapError((failure) =>
    Effect.sync(() => posthog.captureException(Redacted.value(failure.cause)))
  )
)
