import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'
import { useEffect, useRef } from 'react'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'
import type { Connection } from '~/core/connection/sync'
import { runtime } from '~/core/runtime'

const RESOLVE_CONCURRENCY = 3

export const useResolveConnections = (connections: readonly Connection[]) => {
  const resolvedStamp = useRef('')
  const stamp = connections
    .map(({ id, updatedAt }) => `${id}:${updatedAt.getTime()}`)
    .join(',')

  useEffect(() => {
    if (resolvedStamp.current === stamp) {
      return
    }
    resolvedStamp.current = stamp
    const { connectionStringsCollection: strings } = getCollections()
    const resolvable = connections.filter(
      (connection) =>
        connection.syncType !== SyncType.CloudWithoutConnectionString &&
        getAvailability(connection, null).status !== 'unsupported'
    )
    void runtime.runPromise(
      Effect.forEach(
        resolvable,
        (connection) => Effect.ignore(strings.utils.resolve(connection)),
        { concurrency: RESOLVE_CONCURRENCY, discard: true }
      )
    )
  }, [connections, stamp])
}
