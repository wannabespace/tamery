import type {
  DuckDBConnection,
  DuckDBResult,
  DuckDBValue,
  DuckDBValueConverter,
  Json,
} from '@duckdb/node-api'
import { Dialect } from '@tamery/shared/enums/connection-type'
import {
  endsTransaction,
  leavesTransactionOpen,
  splitStatements,
} from '@tamery/sql'
import { Effect } from 'effect'
import { memoize } from 'memoza'

import type { ResultSet, RunOptions, TransactionStatus } from '../../queries'
import { NO_ROW_COUNT, resultSet } from '../../queries'
import type { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import type { TxHandle } from '../../queries/transactions'
import { duckdbDriver } from './driver'
import { connectTo } from './instances'
import type { DuckdbTransport } from './run'
import { DUCKDB } from './run'

const getConverter = memoize((): DuckDBValueConverter<Json> => {
  const { DuckDBTypeId, JsonDuckDBValueConverter, objectArrayFromMapValue } =
    duckdbDriver.load()
  const convert: DuckDBValueConverter<Json> = (value, type, converter) => {
    if (value === null) {
      return null
    }
    if (type.typeId === DuckDBTypeId.INTERVAL) {
      return String(value)
    }
    if (type.typeId === DuckDBTypeId.MAP) {
      return Object.fromEntries(
        objectArrayFromMapValue(value, type, converter).map((entry) => [
          String(entry.key),
          entry.value,
        ])
      )
    }
    return JsonDuckDBValueConverter(value, type, converter)
  }
  return convert
})

const toInput = (value: unknown): DuckDBValue => {
  if (value instanceof Date) {
    return value.toISOString()
  }
  if (value instanceof Uint8Array) {
    return duckdbDriver.load().blobValue(value)
  }
  return (value ?? null) as DuckDBValue
}

const readSet = async (
  result: DuckDBResult,
  maxRows: number
): Promise<Omit<ResultSet, 'truncated'>> => {
  const { ResultReturnType } = duckdbDriver.load()
  try {
    if (result.returnType !== ResultReturnType.QUERY_RESULT) {
      return {
        affectedRows:
          result.returnType === ResultReturnType.CHANGED_ROWS
            ? result.rowsChanged
            : NO_ROW_COUNT,
        columns: [],
        rows: [],
      }
    }
    const json = result.columnTypes().map((type) => type.alias === 'JSON')
    const rows: unknown[][] = []
    for await (const chunk of result.yieldConvertedRows(getConverter())) {
      rows.push(
        ...chunk.map((row) =>
          row.map((value, index) =>
            json[index] && value !== null ? JSON.parse(String(value)) : value
          )
        )
      )
      if (rows.length > maxRows) {
        break
      }
    }
    return { affectedRows: NO_ROW_COUNT, columns: result.columnNames(), rows }
  } finally {
    // WARN(engine): A result left unread blocks its connection's next statement.
    result.closeSync()
  }
}

const statementTexts = (sql: string, values: unknown[]) =>
  values.length > 0
    ? [sql]
    : splitStatements(sql, DUCKDB, { groupTransactions: false }).map(
        (statement) => statement.text
      )

const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.DuckDB, call)

const connected = (connectionString: string, readOnly: boolean) =>
  Effect.acquireRelease(
    driver(() => connectTo(connectionString, readOnly)),
    ({ release }) => Effect.orDie(driver(release))
  ).pipe(Effect.map(({ connection }) => connection))

export const fileTransport = (
  queries: typeof RunningQueries.Service
): DuckdbTransport => {
  const runOn = Effect.fn(function* runOn(
    connection: DuckDBConnection,
    {
      connectionString,
      maxRows = Infinity,
      queryId,
      sql,
      values,
    }: {
      connectionString: string
      sql: string
      values: unknown[]
    } & RunOptions,
    onStatement?: (text: string, failed: boolean) => void
  ) {
    const start = performance.now()
    const inputs = values.map(toInput)
    const sets = yield* queries.run(
      Dialect.DuckDB,
      {
        cancel: driver(() => Promise.resolve(connection.interrupt())),
        connectionString,
        queryId,
      },
      () =>
        Array.fromAsync(statementTexts(sql, values), async (text) => {
          try {
            const set = await readSet(
              await connection.stream(
                text,
                inputs.length > 0 ? inputs : undefined
              ),
              maxRows
            )
            onStatement?.(text, false)
            return set
          } catch (error) {
            onStatement?.(text, true)
            throw error
          }
        })
    )
    return {
      duration: performance.now() - start,
      result: sets.map((set) => resultSet(set, maxRows)),
    }
  })

  const sessionOn = Effect.fn(function* sessionOn(
    connectionString: string,
    opener: string | null,
    readOnly: boolean
  ) {
    const connection = yield* connected(connectionString, readOnly)
    let status: TransactionStatus = opener ? 'open' : 'ended'
    if (opener) {
      yield* driver(() => connection.run(opener))
    }
    return {
      commit: Effect.asVoid(driver(() => connection.run('COMMIT'))),
      execute: (sql, values, options) =>
        runOn(
          connection,
          { connectionString, sql, values, ...options },
          (text, failed) => {
            if (failed) {
              status = status === 'open' ? 'failed' : status
            } else if (endsTransaction(text, DUCKDB)) {
              status = 'ended'
            } else if (leavesTransactionOpen(text, DUCKDB)) {
              status = 'open'
            }
          }
        ),
      rollback: Effect.asVoid(driver(() => connection.run('ROLLBACK'))),
      status: Effect.sync(() => status),
    } satisfies TxHandle
  })

  return {
    openSession: (connectionString) => sessionOn(connectionString, null, false),

    run: ({ connectionString, ...args }) =>
      Effect.scoped(
        connected(connectionString, false).pipe(
          Effect.flatMap((connection) =>
            runOn(connection, { connectionString, ...args })
          )
        )
      ),

    transaction: (connectionString, readOnly) =>
      sessionOn(
        connectionString,
        readOnly ? 'BEGIN TRANSACTION READ ONLY' : 'BEGIN TRANSACTION',
        readOnly
      ),
  }
}
