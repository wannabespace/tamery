import { Dialect } from '@tamery/shared/enums/connection-type'
import type { MaybePromise } from '@tamery/shared/utils'
import { dialects, splitStatements } from '@tamery/sql'

import type {
  QueryExecuteResult,
  ResultSet,
  RunOptions,
  TransactionStatus,
} from '../../queries'
import { NO_ROW_COUNT, resultSet } from '../../queries'

export const SQLITE = dialects[Dialect.SQLite]

export type SqliteValue = bigint | number | string | Uint8Array | null

export type RunStatements = (
  texts: string[],
  values: SqliteValue[],
  maxRows: number
) => Promise<Omit<ResultSet, 'truncated'>[]>

export interface SqliteTransaction {
  commit: () => MaybePromise<void>
  release: () => MaybePromise<void>
  rollback: () => MaybePromise<void>
  run: RunStatements
  status?: () => Promise<TransactionStatus>
}

export interface SqliteTransport {
  run: (
    connectionString: string,
    ...args: Parameters<RunStatements>
  ) => ReturnType<RunStatements>
  transaction: (
    connectionString: string,
    readOnly: boolean
  ) => Promise<SqliteTransaction>
  openSession?: (connectionString: string) => SqliteTransaction
}

const toInput = (value: unknown): SqliteValue => {
  if (typeof value === 'boolean') {
    return Number(value)
  }
  if (value instanceof Date) {
    return value.toISOString()
  }
  return (value ?? null) as SqliteValue
}

export const toOutput = (value: unknown) => {
  if (typeof value === 'bigint') {
    return Number.isSafeInteger(Number(value)) ? Number(value) : String(value)
  }
  if (value instanceof ArrayBuffer || Array.isArray(value)) {
    return new Uint8Array(value)
  }
  return value
}

// WARN(engine): A driver prepares only a text's first statement, so unbound text runs one statement at a time.
export const statementTexts = (sql: string, values: unknown[]) =>
  values.length > 0
    ? [sql]
    : splitStatements(sql, SQLITE, { groupTransactions: false }).map(
        (statement) => statement.text
      )

export const runTimed = async (
  run: RunStatements,
  texts: string[],
  values: unknown[],
  { maxRows = Infinity }: RunOptions
): Promise<QueryExecuteResult> => {
  const start = performance.now()
  const results = await run(texts, values.map(toInput), maxRows)
  return {
    duration: performance.now() - start,
    result: results.map(({ affectedRows, columns, rows }) =>
      resultSet(
        {
          affectedRows: columns.length === 0 ? affectedRows : NO_ROW_COUNT,
          columns,
          rows,
        },
        maxRows
      )
    ),
  }
}
