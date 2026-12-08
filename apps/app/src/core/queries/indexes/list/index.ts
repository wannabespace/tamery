import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

import type { ConnectionResource } from '~/core/connection/sync'
import { bitFlag, nullableString } from '~/core/queries/shared/catalog-fields'
import { createQuery } from '~/core/runtime/query'
import { runtime } from '~/core/runtime/runtime'

import { clickhouseIndexes } from './clickhouse'
import { duckdbIndexes } from './duckdb'
import { mongodbIndexes } from './mongodb'
import { mssqlIndexes } from './mssql'
import { mysqlIndexes } from './mysql'
import { oracleIndexes } from './oracle'
import { postgresIndexes } from './postgres'
import { sqliteIndexes } from './sqlite'

export const indexesType = z
  .object({
    column: nullableString,
    custom_expression: nullableString.optional(),
    granularity: z.number().optional(),
    index_definition: nullableString.optional(),
    included_columns: nullableString.optional(),
    index_type: z.string().optional(),
    is_constraint: bitFlag.optional(),
    is_custom: bitFlag.optional(),
    is_primary: bitFlag,
    is_unique: bitFlag,
    name: z.string(),
    predicate: nullableString.optional(),
    scans: z.number().nullable().optional(),
    schema: z.string(),
    size_bytes: z.number().nullable().optional(),
    table: z.string(),
  })
  .transform(
    ({
      is_unique,
      is_primary,
      is_constraint,
      is_custom,
      index_type,
      index_definition,
      custom_expression,
      included_columns,
      size_bytes,
      ...data
    }) => ({
      ...data,
      constraintOwned: !!is_primary || !!is_constraint,
      custom: !!is_custom,
      customExpression: custom_expression ?? null,
      definition: index_definition,
      included: included_columns ?? null,
      isPrimary: !!is_primary,
      isUnique: !!is_unique,
      sizeBytes: size_bytes ?? null,
      type: index_type,
    })
  )

export const structureQueryKey = (connectionResource: ConnectionResource) => [
  'connection-resource',
  connectionResource.id,
  'structure',
]

const resourceIndexesQuery = createQuery({
  query: {
    clickhouse: clickhouseIndexes,
    duckdb: duckdbIndexes,
    mongodb: mongodbIndexes,
    mssql: mssqlIndexes,
    mysql: mysqlIndexes,
    oracle: oracleIndexes,
    postgres: postgresIndexes,
    sqlite: sqliteIndexes,
  },
  type: indexesType.array(),
})

export const resourceIndexesQueryOptions = ({
  connectionResource,
}: {
  connectionResource: ConnectionResource
}) =>
  queryOptions({
    queryFn: ({ signal }) =>
      runtime.runPromise(resourceIndexesQuery.runOn(connectionResource), {
        signal,
      }),
    queryKey: [...structureQueryKey(connectionResource), 'indexes'],
  })
