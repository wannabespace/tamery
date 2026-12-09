import { useQuery } from '@tanstack/react-query'

import { toRelations } from '~/core/browse/relations'
import { runQuery } from '~/core/browse/run'
import type { Connection } from '~/core/connection/sync'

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
}) =>
  useQuery({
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
      resourceName,
    ],
  })
