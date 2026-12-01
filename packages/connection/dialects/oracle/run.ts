import { Dialect } from '@tamery/shared/enums/connection-type'
import { dialects, splitStatements } from '@tamery/sql'
import { Effect } from 'effect'
import type * as OracleDb from 'oracledb'

import type { RunOptions } from '../../queries'
import { NO_ROW_COUNT, resultSet } from '../../queries'
import type { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { bindable, fetchTypeHandler } from './values'

export const runOn = Effect.fn(function* runOn(
  queries: typeof RunningQueries.Service,
  connection: OracleDb.Connection,
  {
    autoCommit,
    connectionString,
    sql,
    values,
  }: {
    autoCommit: boolean
    connectionString: string
    sql: string
    values: unknown[]
  },
  { maxRows = Infinity, queryId }: RunOptions
) {
  const start = performance.now()
  const results: OracleDb.Result<unknown[]>[] = []
  yield* queries.run(
    Dialect.Oracle,
    {
      cancel: driverCall(Dialect.Oracle, () => connection.break()),
      connectionString,
      queryId,
    },
    async () => {
      // WARN(engine): Oracle runs one statement per call, so unbound text is split first; a PL/SQL unit keeps its own semicolons.
      const texts =
        values.length > 0
          ? [sql]
          : splitStatements(sql, dialects[Dialect.Oracle], {
              groupTransactions: false,
            }).map((statement) => statement.text)
      for (const text of texts) {
        results.push(
          // oxlint-disable-next-line no-await-in-loop -- a script's statements run in order on one connection
          await connection.execute<unknown[]>(text, values.map(bindable), {
            autoCommit,
            fetchTypeHandler,
            maxRows: Number.isFinite(maxRows) ? maxRows + 1 : 0,
          })
        )
      }
    }
  )
  return {
    duration: performance.now() - start,
    result: results.map(({ metaData = [], rows, rowsAffected = null }) =>
      resultSet(
        rows
          ? {
              affectedRows: NO_ROW_COUNT,
              columns: metaData.map((column) => column.name),
              rows,
            }
          : { affectedRows: rowsAffected, columns: [], rows: [] },
        maxRows
      )
    ),
  }
})
