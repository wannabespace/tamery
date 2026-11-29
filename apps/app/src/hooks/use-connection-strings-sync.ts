import { createEffect } from '@tanstack/react-db'
import { Cause, Exit } from 'effect'
import { useEffect } from 'react'

import { useCollections } from '~/core/collections'
import type { Connection } from '~/core/connection/sync'
import { runtime } from '~/lib/runtime'
import { useIsOnline } from '~/store'

export const useConnectionStringsSync = () => {
  const collections = useCollections()
  const isOnline = useIsOnline()

  useEffect(() => {
    if (!collections || !isOnline) {
      return
    }

    const { connectionsCollection, connectionStringsCollection } = collections

    const resolve = async (
      { value }: { value: Connection },
      { signal }: { signal: AbortSignal }
    ) => {
      const exit = await runtime.runPromiseExit(
        connectionStringsCollection.utils.resolve(value),
        { signal }
      )
      // WARN: A disposed effect interrupts its resolve: that settles quietly, as an aborted resolve always has.
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
        throw Cause.squash(exit.cause)
      }
    }

    const effect = createEffect<Connection>({
      onEnter: resolve,
      onUpdate: resolve,
      query: (q) => q.from({ connections: connectionsCollection }),
      skipInitial: false,
    })

    return () => {
      effect.dispose()
    }
  }, [collections, isOnline])
}
