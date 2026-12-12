import { eq, useLiveQuery } from '@tanstack/react-db'

import { getCollections } from '~/core/collections'
import { getAvailability } from '~/core/connection/availability'
import { useRunsOn } from '~/core/machine/runs-on'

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

  const runsOn = useRunsOn()(id)

  return {
    availability: connection
      ? getAvailability(connection, string ?? null, runsOn)
      : null,
    connection: connection ?? null,
    // WARN(contract): A machine opens its own copy's default database: this iPhone's copy may name another one.
    defaultResourceName:
      runsOn.kind === 'phone' ? (string?.defaultResourceName ?? null) : null,
    runsOn,
    string: string ?? null,
  }
}
