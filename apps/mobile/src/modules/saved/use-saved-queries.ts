import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'
import { useRunsOnMachines } from '~/core/machine/runs-on'

export const useSavedQueries = (workspaceId: string | null) => {
  const {
    connectionsCollection,
    connectionsResourcesCollection,
    connectionStringsCollection,
    savedQueriesCollection,
  } = getCollections()
  const getRunsOn = useRunsOnMachines()
  const { data } = useLiveQuery({
    query: (q) =>
      workspaceId
        ? q
            .from({ query: savedQueriesCollection })
            .innerJoin(
              { resource: connectionsResourcesCollection },
              ({ query, resource }) =>
                eq(query.connectionResourceId, resource.id)
            )
            .innerJoin(
              { connection: connectionsCollection },
              ({ connection, resource }) =>
                eq(resource.connectionId, connection.id)
            )
            .leftJoin(
              { string: connectionStringsCollection },
              ({ connection, string }) => eq(connection.id, string.connectionId)
            )
            .where(({ connection }) => eq(connection.workspaceId, workspaceId))
            .orderBy(({ query }) => query.createdAt, 'desc')
        : null,
  })

  return (data ?? []).map(({ string = null, ...row }) => ({
    ...row,
    availability: getAvailability(
      row.connection,
      string,
      getRunsOn(row.connection.id)
    ),
  }))
}

export const useSavedQuery = (id: string) => {
  const {
    connectionsCollection,
    connectionsResourcesCollection,
    connectionStringsCollection,
    savedQueriesCollection,
  } = getCollections()
  const getRunsOn = useRunsOnMachines()
  const { data } = useLiveQuery({
    query: (q) =>
      q
        .from({ query: savedQueriesCollection })
        .innerJoin(
          { resource: connectionsResourcesCollection },
          ({ query, resource }) => eq(query.connectionResourceId, resource.id)
        )
        .innerJoin(
          { connection: connectionsCollection },
          ({ connection, resource }) => eq(resource.connectionId, connection.id)
        )
        .leftJoin(
          { string: connectionStringsCollection },
          ({ connection, string }) => eq(connection.id, string.connectionId)
        )
        .where(({ query }) => eq(query.id, id))
        .findOne(),
  })

  if (!data) {
    return null
  }
  const { string = null, ...row } = data
  return {
    ...row,
    availability: getAvailability(
      row.connection,
      string,
      getRunsOn(row.connection.id)
    ),
  }
}
