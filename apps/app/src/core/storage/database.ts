import { GITHUB_REPO_NAME } from '@tamery/shared/constants'
import {
  BrowserCollectionCoordinator,
  createBrowserWASQLitePersistence,
  openBrowserWASQLiteOPFSDatabase,
} from '@tanstack/browser-db-sqlite-persistence'
import { Effect, Schedule } from 'effect'

import { posthog } from '../analytics/posthog'

const DATABASE_NAME = `${GITHUB_REPO_NAME}.sqlite`

const OPEN_DATABASE_RETRIES = 2
const OPEN_DATABASE_RETRY_DELAY = 500

// WARN(engine): OPFSCoopSyncVFS throws NoModificationAllowedError on a reloaded tab until the browser frees its handles.
export const database = await Effect.runPromise(
  Effect.tryPromise({
    catch: (error) => error,
    try: () => openBrowserWASQLiteOPFSDatabase({ databaseName: DATABASE_NAME }),
  }).pipe(
    Effect.retry({
      schedule: Schedule.exponential(OPEN_DATABASE_RETRY_DELAY),
      times: OPEN_DATABASE_RETRIES,
    }),
    Effect.tapError((error) =>
      Effect.sync(() => posthog.captureException(error))
    )
  )
)

if (import.meta.env.DEV) {
  // @ts-expect-error -- window is not typed
  window.database = database
}

const coordinator = new BrowserCollectionCoordinator({
  dbName: DATABASE_NAME,
})

export const persistence = createBrowserWASQLitePersistence({
  coordinator,
  database,
  schemaMismatchPolicy: 'reset',
})
