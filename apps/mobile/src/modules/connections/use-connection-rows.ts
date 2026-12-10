import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'

export const useConnectionRows = (workspaceId: string | null) => {
  const { connectionsCollection, connectionStringsCollection } =
    getCollections()
  const { data, isLoading } = useLiveQuery({
    query: (q) =>
      workspaceId
        ? q
            .from({ connection: connectionsCollection })
            .leftJoin(
              { string: connectionStringsCollection },
              ({ connection, string }) => eq(connection.id, string.connectionId)
            )
            .where(({ connection }) => eq(connection.workspaceId, workspaceId))
            .orderBy(({ connection }) => connection.name)
        : null,
  })

  return {
    isLoading,
    rows: (data ?? []).map(({ connection, string = null }) => ({
      availability: getAvailability(connection, string),
      connection,
      string,
    })),
  }
}
