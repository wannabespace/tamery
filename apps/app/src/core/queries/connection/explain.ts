import { unsupported } from '@tamery/shared/utils/unsupported'
import { CompiledQuery } from 'kysely'
import type { z } from 'zod'

import { createQuery } from '~/core/runtime/query'

import type { ResultSet } from './custom'
import { runInTransaction } from './transaction'

/** WARN(contract): `analyze` runs the statement: pass it only for a read. */
export const explainQuery = ({
  analyze,
  statement,
}: {
  analyze: boolean
  statement: string
}) =>
  createQuery<z.ZodType<ResultSet[]>>({
    query: {
      clickhouse: (db) =>
        runInTransaction(db, { accessMode: 'read only', commit: false }, [
          CompiledQuery.raw(`EXPLAIN ${statement}`),
        ]),
      duckdb: (db) =>
        runInTransaction(db, { accessMode: 'read only', commit: false }, [
          CompiledQuery.raw(`EXPLAIN ${analyze ? 'ANALYZE ' : ''}${statement}`),
        ]),
      mongodb: unsupported('Query plans'),
      mssql: unsupported('Query plans'),
      // WARN(engine): Not read only: MySQL refuses even EXPLAIN of a write there.
      mysql: (db) =>
        runInTransaction(db, { commit: false }, [
          CompiledQuery.raw(`EXPLAIN ${analyze ? 'ANALYZE ' : ''}${statement}`),
        ]),
      oracle: unsupported('Query plans'),
      postgres: (db) =>
        runInTransaction(db, { accessMode: 'read only', commit: false }, [
          CompiledQuery.raw(
            `EXPLAIN (${analyze ? 'ANALYZE, ' : ''}FORMAT TEXT) ${statement}`
          ),
        ]),
      sqlite: (db) =>
        runInTransaction(db, { commit: false }, [
          CompiledQuery.raw(`EXPLAIN QUERY PLAN ${statement}`),
        ]),
    },
  })
