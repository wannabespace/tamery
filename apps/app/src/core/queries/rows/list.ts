import { mongoPage, selectPage } from '@tamery/connection/queries/select-page'
import type { ColumnTypes } from '@tamery/connection/queries/value-binding'
import { filterSpellings } from '@tamery/connection/queries/value-binding'
import type { ActiveFilter } from '@tamery/shared/filters'
import { EQUAL_FILTER } from '@tamery/shared/filters'
import { infiniteQueryOptions } from '@tanstack/react-query'
import { memoize } from 'memoza'
import { z } from 'zod'

import type { ConnectionResource } from '~/core/connection/sync'
import { DEFAULT_PAGE_LIMIT } from '~/core/connection/utils'
import { createQuery } from '~/core/runtime/query'
import { runtime } from '~/core/runtime/runtime'

import { fromMongodbDocument } from './shape'

const rowType = z.record(z.string(), z.unknown())

export const TABLE_DATA_STALE_TIME = 5 * 60 * 1000

interface PageResult {
  rows: z.input<typeof rowType>[]
}

export interface RowsQueryProps {
  columns?: ColumnTypes
  limit?: number
  select?: string[]
  table: string
  schema: string
  query: {
    filtersConcatOperator?: 'AND' | 'OR'
    orderBy?: Record<string, 'ASC' | 'DESC'>
    filters?: ActiveFilter[]
  }
}

export const resourceRowsQuery = memoize(
  ({
    columns = [],
    limit = DEFAULT_PAGE_LIMIT,
    query,
    ...props
  }: RowsQueryProps & { offset: number }) => {
    const page = { ...props, ...query, limit }
    return createQuery({
      query: {
        clickhouse: (db) =>
          selectPage(db, page, filterSpellings.clickhouse(columns)).execute(),
        duckdb: (db) =>
          selectPage(db, page, filterSpellings.duckdb(columns)).execute(),
        mongodb: async (db) => {
          const documents = await db
            .collection(page.table)
            .aggregate(mongoPage({ ...page, columnTypes: columns }))
          return documents.map((document) =>
            fromMongodbDocument(document, columns)
          )
        },
        mssql: (db) =>
          selectPage(db, page, filterSpellings.mssql(columns)).execute(),
        mysql: (db) =>
          selectPage(db, page, filterSpellings.mysql(columns)).execute(),
        oracle: (db) =>
          selectPage(db, page, filterSpellings.oracle(columns)).execute(),
        postgres: (db) =>
          selectPage(db, page, filterSpellings.postgres(columns)).execute(),
        sqlite: (db) =>
          selectPage(db, page, filterSpellings.sqlite(columns)).execute(),
      },
      type: rowType.array(),
    })
  }
)

export interface TableDataTarget {
  connectionResource: ConnectionResource
  schema: string
  table: string
}

export const resourceTableDataQueryKey = ({
  connectionResource,
  schema,
  table,
}: TableDataTarget) => [
  'connection-resource',
  connectionResource.id,
  'schema',
  schema,
  'table',
  table,
]

export const resourceRowsQueryKey = (target: TableDataTarget) => [
  ...resourceTableDataQueryKey(target),
  'rows',
]

export const resourceRowsQueryInfiniteOptions = memoize(
  ({
    connectionResource,
    schema,
    table,
    query: { orderBy, filters, filtersConcatOperator },
    ...props
  }: {
    connectionResource: ConnectionResource
  } & RowsQueryProps) => {
    const pageLimit = props.limit ?? DEFAULT_PAGE_LIMIT

    return infiniteQueryOptions({
      getNextPageParam: (
        lastPage: PageResult,
        _allPages: PageResult[],
        lastPageParam: number
      ) =>
        lastPage.rows.length === 0 || lastPage.rows.length < pageLimit
          ? null
          : lastPageParam + pageLimit,
      initialPageParam: 0,
      queryFn: async ({ pageParam: offset, signal }) => {
        const result = await runtime.runPromise(
          resourceRowsQuery({
            offset,
            query: {
              filters,
              filtersConcatOperator,
              orderBy,
            },
            schema,
            table,
            ...props,
          }).runOn(connectionResource),
          { signal }
        )

        return {
          rows: result,
        } satisfies PageResult
      },
      queryKey: [
        ...resourceRowsQueryKey({ connectionResource, schema, table }),
        {
          filters,
          filtersConcatOperator,
          orderBy,
        },
      ],
      refetchOnWindowFocus: false,
      select: (data) => data.pages.flatMap((page) => page.rows),
      staleTime: TABLE_DATA_STALE_TIME,
      throwOnError: false,
    })
  }
)

export const matchingRowsQueryOptions = ({
  column,
  connectionResource,
  schema,
  table,
  value,
}: {
  column: string
  connectionResource: ConnectionResource
  schema: string
  table: string
  value: unknown
}) =>
  resourceRowsQueryInfiniteOptions({
    connectionResource,
    query: { filters: [{ column, ref: EQUAL_FILTER, values: [value] }] },
    schema,
    table,
  })
