import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'

export const useResources = (connectionId: string) => {
  const { connectionsResourcesCollection } = getCollections()
  const { data } = useLiveQuery({
    query: (q) =>
      q
        .from({ r: connectionsResourcesCollection })
        .where(({ r }) => eq(r.connectionId, connectionId))
        .orderBy(({ r }) => r.name),
  })

  return data
}
