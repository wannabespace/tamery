import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'

export const useConnectionRows = (workspaceId: string | null) => {
  const { connectionsCollection, connectionStringsCollection } =
    getCollections()
  const { data: connections, isLoading } = useLiveQuery({
    query: (q) =>
      workspaceId
        ? q
            .from({ c: connectionsCollection })
            .where(({ c }) => eq(c.workspaceId, workspaceId))
            .orderBy(({ c }) => c.name)
        : null,
  })
  const { data: strings } = useLiveQuery({
    query: (q) => q.from({ s: connectionStringsCollection }),
  })

  return {
    isLoading,
    rows: (connections ?? []).map((connection) => {
      const string =
        strings?.find(({ connectionId }) => connectionId === connection.id) ??
        null
      return {
        availability: getAvailability(connection, string),
        connection,
        string,
      }
    }),
  }
}
