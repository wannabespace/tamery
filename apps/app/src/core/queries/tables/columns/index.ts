import { queryOptions } from '@tanstack/react-query'
import { type } from 'arktype'
import { Effect } from 'effect'
import { memoize } from 'memoza'

import type { ConnectionResource } from '~/core/connection/sync'
import {
  bitFlag,
  nullableFlag,
  nullableNumber,
  nullableString,
} from '~/core/queries/shared/catalog-fields'
import {
  connectionResourceToQueryParams,
  createQuery,
} from '~/core/runtime/query'
import { runtime } from '~/lib/runtime'

import type { ColumnDefinition, ColumnsFilter } from '../shape'
import { clickhouseColumns } from './clickhouse'
import { duckdbColumns } from './duckdb'
import { mongodbColumns } from './mongodb'
import { mssqlColumns } from './mssql'
import { mysqlColumns } from './mysql'
import { oracleColumns } from './oracle'
import { postgresColumns } from './postgres'
import { sqliteColumns } from './sqlite'

export const columnType = type({
  'attributes?': 'string',
  'collation?': nullableString,
  comment: nullableString,
  'declaredType?': nullableString,
  default: nullableString,
  'editable?': bitFlag,
  'enumName?': 'string',
  id: 'string',
  'isArray?': 'boolean',
  'isGenerated?': nullableFlag,
  'isIdentity?': nullableFlag,
  'maxLength?': nullableNumber,
  nullable: bitFlag,
  'precision?': nullableNumber,
  'scale?': nullableNumber,
  schema: 'string',
  table: 'string',
  type: 'string',
  'typeLabel?': 'string',
}).pipe(
  ({ typeLabel, editable, nullable, isGenerated, isIdentity, ...data }) => ({
    ...data,
    isEditable: Boolean(editable ?? true),
    isGenerated: Boolean(isGenerated),
    isIdentity: Boolean(isIdentity),
    isNullable: Boolean(nullable),
    typeLabel: typeLabel ?? data.type,
  })
)

type CatalogColumn = Partial<
  Pick<
    typeof columnType.infer,
    | 'attributes'
    | 'collation'
    | 'comment'
    | 'declaredType'
    | 'isGenerated'
    | 'isIdentity'
    | 'isNullable'
    | 'typeLabel'
  >
>

export const getColumnDefinition = (
  column: CatalogColumn
): ColumnDefinition => ({
  attributes: column.attributes ?? '',
  collation: column.collation ?? null,
  comment: column.comment ?? null,
  nullable: !!column.isNullable,
  type: column.declaredType ?? column.typeLabel ?? '',
})

export const isComputed = (column: CatalogColumn) =>
  !!column.isGenerated && !column.isIdentity

const columnsQuery = memoize((filter: ColumnsFilter) =>
  createQuery({
    query: {
      clickhouse: (db) => clickhouseColumns(db, filter),
      duckdb: (db) => duckdbColumns(db, filter),
      mongodb: (db) => mongodbColumns(db, filter),
      mssql: (db) => mssqlColumns(db, filter),
      mysql: (db) => mysqlColumns(db, filter),
      oracle: (db) => oracleColumns(db, filter),
      postgres: (db) => postgresColumns(db, filter),
      sqlite: (db) => sqliteColumns(db, filter),
    },
    type: columnType.array(),
  })
)

export const resourceColumnsQueryKey = ({
  connectionResource,
}: {
  connectionResource: ConnectionResource
}) => ['connection-resource', connectionResource.id, 'columns']

export const resourceTableColumnsQueryOptions = ({
  connectionResource,
  table,
  schema,
}: {
  connectionResource: ConnectionResource
  table: string
  schema: string
}) =>
  queryOptions({
    queryFn: ({ signal }) =>
      runtime.runPromise(
        Effect.andThen(
          connectionResourceToQueryParams(connectionResource),
          columnsQuery({ schema, table }).run
        ),
        { signal }
      ),
    queryKey: [
      ...resourceColumnsQueryKey({ connectionResource }),
      schema,
      table,
    ],
  })

export const resourceColumnsQueryOptions = ({
  connectionResource,
}: {
  connectionResource: ConnectionResource
}) =>
  queryOptions({
    queryFn: ({ signal }) =>
      runtime.runPromise(
        Effect.andThen(
          connectionResourceToQueryParams(connectionResource),
          columnsQuery(null).run
        ),
        { signal }
      ),
    queryKey: [...resourceColumnsQueryKey({ connectionResource }), 'all'],
  })

export const resourceTableColumnIdsQueryOptions = (
  params: Parameters<typeof resourceTableColumnsQueryOptions>[0]
) => ({
  ...resourceTableColumnsQueryOptions(params),
  select: (columns: (typeof columnType.infer)[]) =>
    columns.map((column) => column.id),
})
