import type { PhoneDialect } from '@tamery/shared/enums/connection-type'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { Relation } from '~/core/browse/relations'
import type { Page, PageParam, TableShape } from '~/core/browse/rows'
import {
  flattenRows,
  getNextPageParam,
  getPageStatement,
  getShapeStatement,
  isCapped,
  PAGE_SIZE,
  toTableShape,
} from '~/core/browse/rows'
import { runQuery } from '~/core/browse/run'
import type { Connection } from '~/core/connection/sync'
import { getRouteKey, useRunsOn } from '~/core/machine/runs-on'
import { queryClient } from '~/core/query-client'

import type { TableView } from './table-view'

const NO_SHAPE: TableShape = { columns: [], key: [] }
const KEPT_MS = 10 * 60_000

export const useTableRows = ({
  connection,
  dialect,
  relation,
  resourceName,
  view,
}: {
  connection: Connection
  dialect: PhoneDialect
  relation: Relation
  resourceName: string | null
  view: TableView
}) => {
  const route = getRouteKey(useRunsOn()(connection.id))
  const table = [
    'table',
    connection.id,
    connection.updatedAt.getTime(),
    route,
    resourceName,
    relation.schema,
    relation.name,
  ]
  const shapeQuery = useQuery({
    gcTime: KEPT_MS,
    queryFn: async ({ signal }) => {
      const { result } = await runQuery(
        connection,
        { ...getShapeStatement(dialect, relation), resourceName },
        signal
      )
      return toTableShape(result[0]?.rows ?? [])
    },
    queryKey: [...table, 'shape'],
    staleTime: Number.POSITIVE_INFINITY,
  })
  const shape = shapeQuery.isError ? NO_SHAPE : shapeQuery.data
  const rowsKey = [...table, 'rows', view.conditions, view.sort]
  const rowsQuery = useInfiniteQuery({
    enabled: shape !== undefined,
    gcTime: KEPT_MS,
    getNextPageParam: (_last: Page, pages: Page[]) =>
      getNextPageParam(shape ?? NO_SHAPE, view.sort, pages),
    initialPageParam: { offset: 0 } as PageParam,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey.includes(route) ? previous : undefined,
    queryFn: async ({ pageParam, signal }): Promise<Page> => {
      const { result } = await runQuery(
        connection,
        {
          ...getPageStatement(dialect, {
            conditions: view.conditions,
            param: pageParam,
            relation,
            shape: shape ?? NO_SHAPE,
            sort: view.sort,
          }),
          resourceName,
        },
        signal
      )
      const [set] = result
      const rows = set?.rows ?? []
      return {
        columns: set?.columns ?? [],
        hasMore: rows.length > PAGE_SIZE,
        rows: rows.slice(0, PAGE_SIZE),
      }
    },
    queryKey: rowsKey,
    staleTime: Number.POSITIVE_INFINITY,
  })
  const pages = rowsQuery.data?.pages
  const loaded = useMemo(
    () =>
      pages && shape
        ? { ...flattenRows(shape, pages), capped: isCapped(pages) }
        : null,
    [pages, shape]
  )

  const refresh = async () => {
    queryClient.setQueryData<{ pageParams: PageParam[]; pages: Page[] }>(
      rowsKey,
      (data) =>
        data && {
          pageParams: data.pageParams.slice(0, 1),
          pages: data.pages.slice(0, 1),
        }
    )
    await Promise.all([shapeQuery.refetch(), rowsQuery.refetch()])
  }

  return {
    columns: shape?.columns ?? [],
    error: rowsQuery.isFetchNextPageError ? null : (rowsQuery.error ?? null),
    fetchNextPage: () => {
      if (rowsQuery.hasNextPage && !rowsQuery.isFetching) {
        void rowsQuery.fetchNextPage()
      }
    },
    hasMore: rowsQuery.hasNextPage,
    isLoadingMore: rowsQuery.isFetchingNextPage,
    isPlaceholder: rowsQuery.isPlaceholderData,
    loaded,
    moreFailed: rowsQuery.isFetchNextPageError,
    refresh,
    retry: () => rowsQuery.refetch(),
    retryMore: () => rowsQuery.fetchNextPage(),
  }
}
