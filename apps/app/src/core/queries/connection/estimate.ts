import type { Dialect } from '@tamery/shared/enums/connection-type'
import { isSqlDialect } from '@tamery/shared/enums/connection-type'
import { unsupported } from '@tamery/shared/utils/unsupported'
import { dialects, splitStatements } from '@tamery/sql'
import { CompiledQuery } from 'kysely'
import { z } from 'zod'

import { getCapabilities } from '~/core/catalog/capabilities'
import { createQuery } from '~/core/runtime/query'

import { runInTransaction } from './transaction'

const postgresPlan = z
  .tuple([
    z.object({
      Plan: z.object({
        'Node Type': z.string(),
        Operation: z.string().optional(),
        'Plan Rows': z.number(),
        Plans: z.array(z.object({ 'Plan Rows': z.number() })).optional(),
        'Relation Name': z.string().optional(),
        Schema: z.string().optional(),
      }),
    }),
  ])
  .transform(([{ Plan }]) => Plan)

// WARN(security): Data verbs only: EXPLAIN must not take `ANALYZE …` or a procedure call that runs it; planning can still call functions (security.md → MCP server).
const ESTIMATED_COMMANDS = new Set([
  'DELETE',
  'INSERT',
  'MERGE',
  'REPLACE',
  'UPDATE',
])

export const estimateQuery = (text: string, dialect: Dialect) => {
  if (
    !(
      isSqlDialect(dialect) &&
      getCapabilities(dialect).flags.includes('explain')
    )
  ) {
    return null
  }
  const [statement, ...rest] = splitStatements(text, dialects[dialect])
  if (
    rest.length > 0 ||
    !ESTIMATED_COMMANDS.has(statement?.tokens[0]?.text.toUpperCase() ?? '')
  ) {
    return null
  }
  return createQuery<z.ZodType<number | null>>({
    query: {
      clickhouse: unsupported('Row estimates'),
      duckdb: unsupported('Row estimates'),
      mongodb: unsupported('Row estimates'),
      mssql: unsupported('Row estimates'),
      mysql: async (db) => {
        // WARN(engine): Not read only, since MySQL refuses even EXPLAIN of a write there, and TRADITIONAL, since MySQL 9's JSON plan omits a single-table UPDATE or DELETE's rows.
        const [set] = await runInTransaction(db, { commit: false }, [
          CompiledQuery.raw(`EXPLAIN FORMAT=TRADITIONAL ${text}`),
        ])
        if (!set) {
          return null
        }
        const at = (column: string) => set.columns.indexOf(column)
        const [target, ...joined] = set.rows.filter(
          (row) => row[at('id')] === set.rows[0]?.[at('id')]
        )
        const rows = target?.[at('rows')]
        if (joined.length > 0 || typeof rows !== 'number') {
          return null
        }
        return Math.round(
          (rows * Number(target?.[at('filtered')] ?? 100)) / 100
        )
      },
      oracle: unsupported('Row estimates'),
      postgres: async (db) => {
        const [set] = await runInTransaction(
          db,
          { accessMode: 'read only', commit: false },
          [CompiledQuery.raw(`EXPLAIN (FORMAT JSON, VERBOSE) ${text}`)]
        )
        const plan = postgresPlan.parse(set?.rows[0]?.[0])
        const rows =
          (plan['Node Type'] === 'ModifyTable'
            ? plan.Plans?.[0]?.['Plan Rows']
            : plan['Plan Rows']) ?? null
        if (
          plan.Operation === 'Insert' ||
          !plan.Schema ||
          !plan['Relation Name']
        ) {
          return rows
        }
        const target = await db
          .selectFrom('pg_catalog.pg_class')
          .innerJoin(
            'pg_catalog.pg_namespace',
            'pg_catalog.pg_namespace.oid',
            'pg_catalog.pg_class.relnamespace'
          )
          .select('pg_catalog.pg_class.reltuples as count')
          .where('pg_catalog.pg_namespace.nspname', '=', plan.Schema)
          .where('pg_catalog.pg_class.relname', '=', plan['Relation Name'])
          .executeTakeFirst()
        // WARN(engine): A never-analyzed table has no row count (-1, or 0 before Postgres 14), and the planner guesses a thousand rows.
        return (target?.count ?? 0) > 0 ? rows : null
      },
      sqlite: unsupported('Row estimates'),
    },
  })
}
