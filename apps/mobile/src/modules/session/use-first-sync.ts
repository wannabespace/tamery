import { Effect } from 'effect'
import { useEffect, useState } from 'react'

import { getCollections } from '~/core/collections'
import { runtime } from '~/core/runtime'

const FIRST_SYNC_PATIENCE = '5 seconds'

type SyncedCollection =
  | 'connectionsCollection'
  | 'connectionsResourcesCollection'
  | 'savedQueriesCollection'
  | 'workspacesCollection'

const CONNECTIONS: readonly SyncedCollection[] = [
  'connectionsCollection',
  'workspacesCollection',
]

export const useFirstSync = (names = CONNECTIONS) => {
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    const collections = getCollections()
    const fiber = runtime.runFork(
      Effect.forEach(
        names,
        (name) => Effect.promise(() => collections[name].utils.whenSynced()),
        { concurrency: 'unbounded', discard: true }
      ).pipe(
        Effect.timeoutOption(FIRST_SYNC_PATIENCE),
        Effect.andThen(() => Effect.sync(() => setSynced(true)))
      )
    )
    return () => fiber.interruptUnsafe()
  }, [names])

  return synced
}
