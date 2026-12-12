import { useQuery } from '@tanstack/react-query'

import { toRelations } from '~/core/browse/relations'
import { runQuery } from '~/core/browse/run'
import type { Connection } from '~/core/connection/sync'
import { getRouteKey, useRunsOn } from '~/core/machine/runs-on'

export const useRelations = ({
  connection,
  enabled,
  resourceName,
  sql,
}: {
  connection: Connection
  enabled: boolean
  resourceName: string | null
  sql: string
}) => {
  const route = getRouteKey(useRunsOn()(connection.id))
  return useQuery({
    enabled,
    queryFn: async ({ signal }) => {
      const { result } = await runQuery(
        connection,
        { query: sql, resourceName },
        signal
      )
      return toRelations(result[0]?.rows ?? [])
    },
    queryKey: [
      'relations',
      connection.id,
      connection.updatedAt.getTime(),
      route,
      resourceName,
    ],
  })
}
