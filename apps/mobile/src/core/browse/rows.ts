import { coldDialect, toQueryPayload } from '@tamery/connection/queries/kysely'
import { selectPage } from '@tamery/connection/queries/select-page'
import { filterSpellings } from '@tamery/connection/queries/value-binding'
import type { PhoneDialect } from '@tamery/shared/enums/connection-type'
import type { ActiveFilter } from '@tamery/shared/filters'
import { EQUAL_FILTER, toKyselyFilter } from '@tamery/shared/filters'
import { sql } from 'kysely'

import type { Condition } from './conditions'
import { filterRef, toActiveFilters } from './conditions'
import type { Relation } from './relations'

export const PAGE_SIZE = 100
const ROW_CEILING = 2000
const CELL_CEILING = 200_000

export const rowCeiling = (columnCount: number) =>
  Math.max(
    PAGE_SIZE,
    Math.min(
      ROW_CEILING,
      Math.floor(CELL_CEILING / Math.max(columnCount, 1) / PAGE_SIZE) *
        PAGE_SIZE
    )
  )

export interface TableColumn {
  name: string
  type: string
}

export interface TableShape {
  columns: TableColumn[]
  key: string[]
}

export interface Sort {
  column: string
  direction: 'ASC' | 'DESC'
}

export type PageParam = { after: unknown[] } | { offset: number }

export interface Page {
  columns: string[]
  hasMore: boolean
  rows: unknown[][]
}

// WARN(engine): Column order is the contract: `toTableShape` reads name, type, key position by position. Postgres' `indkey` subscripts start at 0.
const SHAPE = {
  clickhouse: (schema: string, name: string) => sql`SELECT name, type, 0
FROM system.columns
WHERE database = ${schema} AND table = ${name}
ORDER BY position`,
  mysql: (
    schema: string,
    name: string
  ) => sql`SELECT c.column_name AS column_name, c.column_type AS column_type, COALESCE(k.ordinal_position, 0) AS key_position
FROM information_schema.columns c
LEFT JOIN information_schema.key_column_usage k ON k.constraint_name = 'PRIMARY'
  AND k.table_schema = c.table_schema AND k.table_name = c.table_name AND k.column_name = c.column_name
WHERE c.table_schema = ${schema} AND c.table_name = ${name}
ORDER BY c.ordinal_position`,
  postgres: (
    schema: string,
    name: string
  ) => sql`SELECT a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod),
  COALESCE(array_position(i.indkey::int2[], a.attnum) + 1, 0)
FROM pg_catalog.pg_attribute a
LEFT JOIN pg_catalog.pg_index i ON i.indrelid = a.attrelid AND i.indisprimary
WHERE a.attrelid = (quote_ident(${schema}) || '.' || quote_ident(${name}))::regclass
  AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY a.attnum`,
  sqlite: (schema: string, name: string) =>
    sql`SELECT name, type, pk FROM pragma_table_info(${name}, ${schema}) ORDER BY cid`,
} satisfies Record<PhoneDialect, (schema: string, name: string) => unknown>

export const getShapeStatement = (dialect: PhoneDialect, relation: Relation) =>
  toQueryPayload(
    dialect,
    SHAPE[dialect](relation.schema, relation.name).compile(coldDialect(dialect))
  )

export const toTableShape = (rows: unknown[][]): TableShape => {
  const columns = rows.map(([name, type, position]) => ({
    name: String(name),
    position: Number(position),
    type: String(type ?? ''),
  }))
  return {
    columns: columns.map(({ name, type }) => ({ name, type })),
    key: columns
      .filter(({ position }) => position > 0)
      .toSorted((a, b) => a.position - b.position)
      .map(({ name }) => name),
  }
}

const isKeyset = ({ key }: TableShape, sort: Sort | null) =>
  key.length > 0 &&
  (sort === null || (key.length === 1 && sort.column === key[0]))

export const getPageStatement = (
  dialect: PhoneDialect,
  {
    conditions,
    param,
    relation,
    shape,
    sort,
  }: {
    conditions: Condition[]
    param: PageParam
    relation: Relation
    shape: TableShape
    sort: Sort | null
  }
) => {
  const spelling = filterSpellings[dialect](
    shape.columns.map(({ name, type }) => ({ id: name, type }))
  )
  const orderBy: Record<string, Sort['direction']> = sort
    ? { [sort.column]: sort.direction }
    : {}
  for (const column of shape.key) {
    orderBy[column] ??= 'ASC'
  }
  const filters = conditions.flatMap((condition) =>
    toActiveFilters(dialect, condition)
  )
  let query = selectPage(
    coldDialect(dialect),
    {
      filters: filters.length > 0 ? filters : undefined,
      limit: PAGE_SIZE + 1,
      offset: 'offset' in param ? param.offset : 0,
      orderBy,
      schema: relation.schema,
      table: relation.name,
    },
    spelling
  )
  if ('after' in param) {
    const past = filterRef(sort?.direction === 'DESC' ? 'lt' : 'gt')
    const { after } = param
    query = query.where((eb) =>
      eb.or(
        shape.key.map((column, index) =>
          toKyselyFilter(
            eb,
            [
              ...shape.key
                .slice(0, index)
                .map((tied, position): ActiveFilter => ({
                  column: tied,
                  ref: EQUAL_FILTER,
                  values: [after[position]],
                })),
              { column, ref: past, values: [after[index]] },
            ],
            'AND',
            spelling
          )
        )
      )
    )
  }
  return toQueryPayload(dialect, query.compile())
}

const isCursorValue = (value: unknown) =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'bigint'

const loadedRows = (pages: Page[]) =>
  pages.reduce((count, page) => count + page.rows.length, 0)

export const isCapped = (pages: Page[]) => {
  const last = pages.at(-1)
  return (
    last?.hasMore === true &&
    loadedRows(pages) >= rowCeiling(last.columns.length)
  )
}

export const getNextPageParam = (
  shape: TableShape,
  sort: Sort | null,
  pages: Page[]
): PageParam | undefined => {
  const last = pages.at(-1)
  if (!last?.hasMore || isCapped(pages)) {
    return undefined
  }
  const loaded = loadedRows(pages)
  if (isKeyset(shape, sort)) {
    const row = last.rows.at(-1) ?? []
    const after = shape.key.map((column) => row[last.columns.indexOf(column)])
    if (after.every(isCursorValue)) {
      return { after }
    }
  }
  return { offset: loaded }
}

export const flattenRows = (shape: TableShape, pages: Page[]) => {
  const columns = pages[0]?.columns ?? []
  const rows = pages.flatMap((page) => page.rows)
  const keyIndexes = shape.key.map((column) => columns.indexOf(column))
  if (keyIndexes.length === 0 || keyIndexes.includes(-1)) {
    return { columns, rows }
  }
  const seen = new Set<string>()
  return {
    columns,
    rows: rows.filter((row) => {
      const id = keyIndexes.map((index) => String(row[index])).join('\u0000')
      if (seen.has(id)) {
        return false
      }
      seen.add(id)
      return true
    }),
  }
}
