import type { Dialect } from '@tamery/shared/enums/connection-type'
import { quoteIdentifier } from '@tamery/sql/identifier'

import type { PhoneDialect } from '../connection/availability'
import { isPhoneDialect } from '../connection/availability'

export type RelationKind = 'materialized view' | 'table' | 'view'

export interface Relation {
  kind: RelationKind
  name: string
  schema: string
}

// WARN(engine): Column order is the contract: `toRelations` reads schema, name, kind by position, and MySQL names columns in upper case unless aliased.
const LIST_RELATIONS = {
  clickhouse: `SELECT database AS schema_name, name AS table_name,
  CASE WHEN engine = 'MaterializedView' THEN 'materialized view' WHEN engine LIKE '%View%' THEN 'view' ELSE 'table' END AS table_kind
FROM system.tables
WHERE is_temporary = 0 AND database = currentDatabase() AND name NOT LIKE '.inner%'
ORDER BY name`,
  mysql: `SELECT table_schema AS schema_name, table_name AS table_name,
  CASE WHEN table_type = 'VIEW' THEN 'view' ELSE 'table' END AS table_kind
FROM information_schema.tables
WHERE table_schema NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')
ORDER BY table_schema, table_name`,
  postgres: `SELECT n.nspname AS schema_name, c.relname AS table_name,
  CASE c.relkind WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view' ELSE 'table' END AS table_kind
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f') AND NOT c.relispartition
  AND left(n.nspname, 3) <> 'pg_' AND n.nspname <> 'information_schema'
ORDER BY n.nspname, c.relname`,
  // WARN(engine): D1 refuses a read that touches its `_cf_` tables and `LIKE` treats `_` as a wildcard, hence `substr`.
  sqlite: `SELECT 'main' AS schema_name, name AS table_name, type AS table_kind
FROM sqlite_master
WHERE type IN ('table', 'view') AND substr(name, 1, 7) <> 'sqlite_' AND substr(name, 1, 4) <> '_cf_'
ORDER BY name`,
} satisfies Record<PhoneDialect, string>

export const getListRelationsSql = (dialect: Dialect) =>
  isPhoneDialect(dialect) ? LIST_RELATIONS[dialect] : null

export const toRelations = (rows: unknown[][]): Relation[] =>
  rows.map(([schema, name, kind]) => ({
    kind: kind === 'view' || kind === 'materialized view' ? kind : 'table',
    name: String(name),
    schema: String(schema),
  }))

export const groupBySchema = (relations: readonly Relation[]) => {
  const schemas = new Map<string, Relation[]>()
  for (const relation of relations) {
    schemas.set(relation.schema, [
      ...(schemas.get(relation.schema) ?? []),
      relation,
    ])
  }
  return [...schemas]
}

export const TABLE_PAGE_SIZE = 100

export const getPageSql = (
  dialect: PhoneDialect,
  { page, relation }: { page: number; relation: Relation }
) =>
  `SELECT * FROM ${quoteIdentifier(relation.schema, dialect)}.${quoteIdentifier(relation.name, dialect)} LIMIT ${TABLE_PAGE_SIZE + 1} OFFSET ${page * TABLE_PAGE_SIZE}`
