import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'

export const useConnection = (id: string) => {
  const { connectionsCollection, connectionStringsCollection } =
    getCollections()
  const { data: connection } = useLiveQuery({
    query: (q) =>
      q
        .from({ c: connectionsCollection })
        .where(({ c }) => eq(c.id, id))
        .findOne(),
  })
  const { data: string } = useLiveQuery({
    query: (q) =>
      q
        .from({ s: connectionStringsCollection })
        .where(({ s }) => eq(s.connectionId, id))
        .findOne(),
  })

  return {
    availability: connection
      ? getAvailability(connection, string ?? null)
      : null,
    connection: connection ?? null,
    string: string ?? null,
  }
}
