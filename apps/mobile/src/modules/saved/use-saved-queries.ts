import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'

const useConnectionStrings = () => {
  const { connectionStringsCollection } = getCollections()
  const { data } = useLiveQuery({
    query: (q) => q.from({ s: connectionStringsCollection }),
  })
  return data ?? []
}

export const useSavedQueries = (workspaceId: string | null) => {
  const {
    connectionsCollection,
    connectionsResourcesCollection,
    savedQueriesCollection,
  } = getCollections()
  const strings = useConnectionStrings()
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
            .where(({ connection }) => eq(connection.workspaceId, workspaceId))
            .orderBy(({ query }) => query.createdAt, 'desc')
        : null,
  })

  return (data ?? []).map((row) => ({
    ...row,
    availability: getAvailability(
      row.connection,
      strings.find(({ connectionId }) => connectionId === row.connection.id) ??
        null
    ),
  }))
}

export const useSavedQuery = (id: string) => {
  const {
    connectionsCollection,
    connectionsResourcesCollection,
    savedQueriesCollection,
  } = getCollections()
  const strings = useConnectionStrings()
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
        .where(({ query }) => eq(query.id, id))
        .findOne(),
  })

  return data
    ? {
        ...data,
        availability: getAvailability(
          data.connection,
          strings.find(
            ({ connectionId }) => connectionId === data.connection.id
          ) ?? null
        ),
      }
    : null
}
