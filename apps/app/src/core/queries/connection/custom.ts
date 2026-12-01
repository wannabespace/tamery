import type { Kysely } from 'kysely'
import { CompiledQuery } from 'kysely'
import { z } from 'zod'

import { createQuery } from '~/core/runtime/query'

const resultSetType = z.object({
  affectedRows: z.number().nullable(),
  columns: z.array(z.string()),
  rows: z.array(z.array(z.unknown())),
  truncated: z.boolean(),
})

export type ResultSet = z.infer<typeof resultSetType>

export const resultSetsType = z
  .object({ rows: resultSetType.array() })
  .transform(({ rows }) => rows)

// WARN(contract): No `type` on purpose: it would retry a write on reconnect.
export const customQuery = ({
  query,
  values,
}: {
  query: string
  values?: unknown[]
}) => {
  const compiled = CompiledQuery.raw(query, values)
  const run = async <DB>(db: Kysely<DB>) =>
    resultSetsType.parse(await db.executeQuery(compiled))

  return createQuery<z.ZodType<ResultSet[]>>({
    query: {
      clickhouse: run,
      duckdb: run,
      mongodb: (db) => db.run(query),
      mssql: run,
      mysql: run,
      oracle: run,
      postgres: run,
      sqlite: run,
    },
  })
}
