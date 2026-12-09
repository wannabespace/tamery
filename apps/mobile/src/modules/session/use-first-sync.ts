import { Effect } from 'effect'
import { useEffect, useState } from 'react'

import { getCollections } from '~/core/collections'
import { runtime } from '~/core/runtime'

const FIRST_SYNC_PATIENCE = '5 seconds'

export const useFirstSync = () => {
  const [synced, setSynced] = useState(false)

  useEffect(() => {
    const { connectionsCollection, workspacesCollection } = getCollections()
    const fiber = runtime.runFork(
      Effect.all(
        [
          Effect.promise(() => connectionsCollection.utils.whenSynced()),
          Effect.promise(() => workspacesCollection.utils.whenSynced()),
        ],
        { discard: true }
      ).pipe(
        Effect.timeoutOption(FIRST_SYNC_PATIENCE),
        Effect.andThen(() => Effect.sync(() => setSynced(true)))
      )
    )
    return () => fiber.interruptUnsafe()
  }, [])

  return synced
}
