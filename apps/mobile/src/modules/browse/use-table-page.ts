import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { TABLE_PAGE_SIZE, getPageSql } from '~/core/browse/relations'
import type { Relation } from '~/core/browse/relations'
import { runQuery } from '~/core/browse/run'
import type { PhoneDialect } from '~/core/connection/availability'
import type { Connection } from '~/core/connection/sync'

export const useTablePage = ({
  connection,
  dialect,
  page,
  relation,
  resourceName,
}: {
  connection: Connection
  dialect: PhoneDialect
  page: number
  relation: Relation
  resourceName: string | null
}) =>
  useQuery({
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const { result } = await runQuery(
        connection,
        { query: getPageSql(dialect, { page, relation }), resourceName },
        signal
      )
      const [set] = result
      return {
        columns: set?.columns ?? [],
        hasNext: (set?.rows.length ?? 0) > TABLE_PAGE_SIZE,
        rows: (set?.rows ?? []).slice(0, TABLE_PAGE_SIZE),
      }
    },
    queryKey: [
      'table',
      connection.id,
      connection.updatedAt.getTime(),
      resourceName,
      relation.schema,
      relation.name,
      page,
    ],
  })
