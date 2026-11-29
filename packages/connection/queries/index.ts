import type { AnyFunction } from '@tamery/shared/utils'
import { handleAggregateError, uppercaseFirst } from '@tamery/shared/utils'

export interface QueryExecuteResult {
  result: ResultSet[]
  duration: number
}

// oxlint-disable-next-line tamery/no-comments
// Wire value: released machines and the proxy send `null`.
export const NO_ROW_COUNT = null

export interface ResultSet {
  columns: string[]
  rows: unknown[][]
  affectedRows: number | typeof NO_ROW_COUNT
  truncated: boolean
}

export interface RunOptions {
  queryId?: string
  maxRows?: number
}

// oxlint-disable-next-line tamery/no-comments
// Callers keep one row past `maxRows`, which is how it tells the set was truncated.
export const resultSet = (
  { affectedRows, columns, rows }: Omit<ResultSet, 'truncated'>,
  maxRows: number
): ResultSet => ({
  affectedRows,
  columns,
  rows: rows.slice(0, maxRows),
  truncated: rows.length > maxRows,
})

export const rowObjects = ([first]: ResultSet[]) =>
  first
    ? first.rows.map((row) =>
        Object.fromEntries(first.columns.map((column, i) => [column, row[i]]))
      )
    : []

// oxlint-disable-next-line tamery/no-comments
// Lowercase, as Kysely validates them; interpolated into the opener's SQL.
export interface TransactionSettings {
  accessMode?: string
  isolationLevel?: string
}

export type TransactionStatus = 'ended' | 'failed' | 'open'

export interface QueryExecutor {
  execute: (
    args: {
      connectionString: string
      query: string
      values?: unknown[]
    } & RunOptions
  ) => Promise<QueryExecuteResult>
  beginTransaction: (
    args: {
      connectionString: string
      ownerId?: string
    } & TransactionSettings
  ) => Promise<{ txId: string }>
  openSession: (args: {
    connectionString: string
    ownerId?: string
  }) => Promise<{ txId: string }>
  executeTransaction: (
    args: {
      txId: string
      query: string
      values: unknown[]
      ownerId?: string
    } & RunOptions
  ) => Promise<QueryExecuteResult>
  transactionStatus: (args: {
    txId: string
    ownerId?: string
  }) => Promise<TransactionStatus>
  commitTransaction: (args: { txId: string; ownerId?: string }) => Promise<void>
  rollbackTransaction: (args: {
    txId: string
    ownerId?: string
  }) => Promise<void>
  cancel: (args: { connectionString: string; queryId: string }) => Promise<void>
}

export const replaceErrorPrefix = (message: string) =>
  message.toLowerCase().startsWith('error: ') ? message.slice(7) : message

export const handleQueryError = <T extends AnyFunction>(fn: T): T =>
  (async (...args: Parameters<T>): Promise<Awaited<ReturnType<T>>> => {
    try {
      return await handleAggregateError(fn)(...args)
    } catch (error) {
      if (!(error instanceof Error)) {
        throw error
      }

      throw new Error(uppercaseFirst(replaceErrorPrefix(error.message)), {
        cause: error,
      })
    }
  }) as T
