import type { AnyFunction } from '@tamery/shared/utils'
import { handleAggregateError, uppercaseFirst } from '@tamery/shared/utils'
import type { Effect } from 'effect'

import type { DriverError } from '../errors/errors'

export interface QueryExecuteResult {
  result: ResultSet[]
  duration: number
}

// WARN: Wire value: the proxy sends `null`.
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

// WARN: Callers fetch one row past `maxRows`; that extra row is how it tells the set was truncated.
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

// WARN: Interpolated into the opener's SQL; lowercase, as Kysely validates them.
export interface TransactionSettings {
  accessMode?: string
  isolationLevel?: string
}

export type TransactionStatus = 'ended' | 'failed' | 'open'

export interface Executor {
  execute: (
    args: {
      connectionString: string
      query: string
      values?: unknown[]
    } & RunOptions
  ) => Effect.Effect<QueryExecuteResult, DriverError>
  beginTransaction: (
    args: {
      connectionString: string
      ownerId?: string
    } & TransactionSettings
  ) => Effect.Effect<{ txId: string }, DriverError>
  openSession: (args: {
    connectionString: string
    ownerId?: string
  }) => Effect.Effect<{ txId: string }, DriverError>
  executeTransaction: (
    args: {
      txId: string
      query: string
      values: unknown[]
      ownerId?: string
    } & RunOptions
  ) => Effect.Effect<QueryExecuteResult, DriverError>
  transactionStatus: (args: {
    txId: string
    ownerId?: string
  }) => Effect.Effect<TransactionStatus, DriverError>
  commitTransaction: (args: {
    txId: string
    ownerId?: string
  }) => Effect.Effect<void, DriverError>
  rollbackTransaction: (args: {
    txId: string
    ownerId?: string
  }) => Effect.Effect<void, DriverError>
  cancel: (args: {
    connectionString: string
    queryId: string
  }) => Effect.Effect<void, DriverError>
}

export type QueryExecutor = {
  [Method in keyof Executor]: (
    args: Parameters<Executor[Method]>[0]
  ) => Promise<Effect.Success<ReturnType<Executor[Method]>>>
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
