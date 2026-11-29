import type { ColumnTypes } from '@tamery/connection/queries/value-binding'
import { clickhouseBindValue } from '@tamery/connection/queries/value-binding'
import { fromWire, toWire } from '@tamery/mongo/values'
import type { SqlDialect } from '@tamery/shared/enums/connection-type'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { likeToRegex, toMongoPipeline } from '@tamery/shared/filters'
import type { ActiveFilter } from '@tamery/shared/filters'
import type { Expression, ExpressionBuilder, SqlBool } from 'kysely'
import { sql } from 'kysely'

import { getCapabilities } from '~/core/catalog/capabilities'
import type { Column } from '~/core/table/cell/utils'
import { isComparableColumn } from '~/core/table/cell/utils'

// oxlint-disable-next-line ts/no-explicit-any
type Eb = ExpressionBuilder<any, any>

export type ContainsText = (
  eb: Eb,
  column: string,
  pattern: string
) => Expression<SqlBool>

export const textContains: Record<SqlDialect, ContainsText> = {
  clickhouse: (eb, column, pattern) =>
    eb(eb.fn('toString', [eb.ref(column)]), 'ilike', pattern),
  duckdb: (eb, column, pattern) =>
    eb(eb.cast(eb.ref(column), 'varchar'), 'ilike', pattern),
  mssql: (eb, column, pattern) =>
    eb(eb.cast(eb.ref(column), sql`nvarchar(max)`), 'like', pattern),
  mysql: (eb, column, pattern) =>
    eb(eb.cast(eb.ref(column), 'char'), 'like', pattern),
  oracle: (eb, column, pattern) =>
    eb(
      eb.fn('upper', [eb.ref(column)]),
      'like',
      eb.fn('upper', [eb.val(pattern)])
    ),
  postgres: (eb, column, pattern) =>
    eb(eb.cast(eb.ref(column), 'text'), 'ilike', pattern),
  sqlite: (eb, column, pattern) =>
    eb(eb.cast(eb.ref(column), 'text'), 'like', pattern),
}

export type BindValue = (columnType: string, value: unknown) => unknown

const bindJsonAsText = (dialect: Dialect): BindValue => {
  const { json } = getCapabilities(dialect).columnTypes

  return (columnType, value) => {
    if (value === undefined) {
      return sql`default`
    }
    // oxlint-disable-next-line tamery/no-comments
    // Drafts hold parsed json like driver values do; bound as is, an array would become a SQL array and a string invalid json.
    return value !== null && json.test(columnType)
      ? JSON.stringify(value)
      : value
  }
}

const clickhouseJsonColumnType = getCapabilities(Dialect.ClickHouse).columnTypes
  .json
const duckdbJsonColumnType = getCapabilities(Dialect.DuckDB).columnTypes.json
const clickhouseBind =
  (parseJson: (columnType: string, json: string) => unknown): BindValue =>
  (columnType, value) => {
    if (value === undefined) {
      return sql`default`
    }
    if (value === null) {
      return value
    }
    // oxlint-disable-next-line tamery/no-comments
    // No string casts to a ClickHouse Map or Tuple.
    if (clickhouseJsonColumnType.test(columnType)) {
      return parseJson(columnType, `{"v":${JSON.stringify(value)}}`)
    }
    return clickhouseBindValue(columnType, value)
  }

const bindOracleJson = bindJsonAsText(Dialect.Oracle)
const oracleDateTimeType = /^(?:DATE|TIMESTAMP)\b/iu
// oxlint-disable-next-line tamery/no-comments
// The session's NLS formats put a space between date and time, so ISO's T fails with ORA-01861.
const ISO_TIME_SEPARATOR = /(?<=^\d{4}-\d{2}-\d{2})T/u

// oxlint-disable-next-line tamery/no-comments
/** `undefined` binds the column's DEFAULT; MongoDB has none, so there the field is left out. */
export const bindValue: Record<Dialect, BindValue> = {
  clickhouse: clickhouseBind(
    (columnType, json) =>
      sql`(select v from format(JSONEachRow, ${`v ${columnType}`}, ${json}))`
  ),
  duckdb: (columnType, value) => {
    if (value === undefined) {
      return sql`default`
    }
    // oxlint-disable-next-line tamery/no-comments
    // Text casts to a list or struct but not to a map; through JSON it reaches all three.
    return value !== null && duckdbJsonColumnType.test(columnType)
      ? sql`CAST(CAST(${JSON.stringify(value)} AS JSON) AS ${sql.raw(columnType)})`
      : value
  },
  mongodb: toWire,
  mssql: bindJsonAsText(Dialect.MSSQL),
  mysql: bindJsonAsText(Dialect.MySQL),
  oracle: (columnType, value) => {
    const bound = bindOracleJson(columnType, value)
    return typeof bound === 'string' && oracleDateTimeType.test(columnType)
      ? bound.replace(ISO_TIME_SEPARATOR, ' ')
      : bound
  },
  postgres: bindJsonAsText(Dialect.Postgres),
  sqlite: bindJsonAsText(Dialect.SQLite),
}

const NO_FORMAT_FUNCTION = /Unknown table function format\b/u

const CLICKHOUSE_MAP_TYPE = /^Map\([^,(]+(?:\([^)]*\))?,\s*(?<value>.+)\)$/u

// oxlint-disable-next-line tamery/no-comments
// ClickHouse 21.12 has no `format()`. There only `JSONExtract` parses a value, and it writes the type's default for a misfit where `format(JSONEachRow)` rejects it. It cannot return a Map, so a Map is cast from its key-value pairs; a Map nested in another type stays unwritable there.
const bindClickhouseWithoutFormat = clickhouseBind((columnType, json) => {
  const map = CLICKHOUSE_MAP_TYPE.exec(columnType)?.groups
  return map
    ? sql`CAST(JSONExtractKeysAndValues(${json}, 'v', ${map.value}), ${columnType})`
    : sql`JSONExtract(${json}, 'v', ${columnType})`
})

// oxlint-disable-next-line tamery/no-comments
/** Retries once with the `JSONExtract` binder, so `write` must be a single statement or fail before its first one runs. */
export const clickhouseWrite = async <T>(
  write: (bind: BindValue) => Promise<T>
) => {
  try {
    return await write(bindValue.clickhouse)
  } catch (error) {
    if (!(error instanceof Error && NO_FORMAT_FUNCTION.test(error.message))) {
      throw error
    }
    return write(bindClickhouseWithoutFormat)
  }
}

export const bindRow = (
  bind: BindValue,
  columns: ColumnTypes,
  row: Record<string, unknown>
) =>
  Object.fromEntries(
    Object.entries(row).map(([id, value]) => [
      id,
      bind(columns.find((column) => column.id === id)?.type ?? '', value),
    ])
  )

export const matchesPrimaryKeys = (
  eb: Eb,
  bind: BindValue,
  columns: ColumnTypes,
  primaryKeys: Record<string, unknown>
) =>
  eb.and(
    Object.entries(bindRow(bind, columns, primaryKeys)).map(([id, value]) =>
      value === null ? eb(id, 'is', null) : eb(id, '=', value)
    )
  )

const definedFields = (values: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined)
  )

export const mongodbDocument = (
  columns: ColumnTypes,
  values: Record<string, unknown>
) => bindRow(bindValue.mongodb, columns, definedFields(values))

export const fromMongodbDocument = (
  document: Record<string, unknown>,
  columns: ColumnTypes = []
) =>
  Object.fromEntries(
    Object.entries(document).map(([field, value]) => [
      field,
      // oxlint-disable-next-line tamery/no-comments
      // A mixed-type column has no single BSON type for toWire to rebuild from, so its values stay Extended JSON: collapsing an ObjectId to its hex would give it the grid key of a same-hex string _id, and a write could hit the wrong document.
      columns.find((column) => column.id === field)?.type === 'mixed'
        ? value
        : fromWire(value),
    ])
  )

export const mongodbMatch = (
  columns: ColumnTypes = [],
  filters: ActiveFilter[] = []
) =>
  toMongoPipeline(filters, undefined, (column, value) =>
    bindValue.mongodb(
      columns.find(({ id }) => id === column)?.type ?? '',
      value
    )
  )

// oxlint-disable-next-line tamery/no-comments
/** Matches as SQL's `%term%` does on the other engines, with `%` and `_` still wildcards inside the term. */
export const mongodbTextContains = (column: string, term: string) => ({
  [column]: { $options: 'i', $regex: likeToRegex(`%${term}%`) },
})

// oxlint-disable-next-line tamery/no-comments
/** A column's unique constraint, unless one of that constraint's columns carries another: `rowIdentity` takes the columns sharing a name as the whole key. */
export const uniqueKeyOf = (
  constraints: { column: string | null; name: string; type: string }[],
  column: string
) => {
  const unique = constraints.filter(
    (constraint) => constraint.type === 'unique'
  )
  const firstOf = (id: string | null) =>
    unique.find((constraint) => constraint.column === id)?.name
  const name = firstOf(column)
  return unique.every(
    (constraint) =>
      constraint.name !== name || firstOf(constraint.column) === name
  )
    ? name
    : undefined
}

type IdentityColumn = Pick<
  Column,
  'id' | 'isArray' | 'isNullable' | 'primaryKey' | 'type' | 'unique'
>

// oxlint-disable-next-line tamery/no-comments
/**
 * The columns a write finds a row by: its primary key where keys are unique, else a unique key with no nullable column, else every column `=` can compare.
 * `unique: false` means the match can reach identical rows too, so writes count first.
 */
export const rowIdentity = (columns: IdentityColumn[], dialect: Dialect) => {
  const primary = columns.filter((column) => column.primaryKey)
  if (
    primary.length > 0 &&
    getCapabilities(dialect).flags.includes('uniqueKeys')
  ) {
    return { columns: primary.map((column) => column.id), unique: true }
  }
  const uniqueKey = Object.values(
    Object.groupBy(columns, (column) => column.unique ?? '')
  ).find(
    (group) => group?.[0]?.unique && group.every((column) => !column.isNullable)
  )
  if (uniqueKey) {
    return { columns: uniqueKey.map((column) => column.id), unique: true }
  }
  return {
    columns: columns
      .filter((column) => isComparableColumn(dialect, column))
      .map((column) => column.id),
    unique: false,
  }
}

// oxlint-disable-next-line tamery/no-comments
// SQL Server caps a statement at 2100 bound parameters, Cloudflare D1 (the tightest SQLite location) at 100.
const PARAMETER_LIMITS: Partial<Record<Dialect, number>> = {
  mssql: 2000,
  sqlite: 100,
}
const MAX_ROWS_PER_STATEMENT = 500

export const rowsPerStatement = (dialect: Dialect, valuesPerRow: number) =>
  Math.max(
    1,
    Math.min(
      MAX_ROWS_PER_STATEMENT,
      Math.floor((PARAMETER_LIMITS[dialect] ?? Infinity) / valuesPerRow)
    )
  )
