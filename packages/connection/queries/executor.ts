import { Context } from 'effect'
import type { Effect } from 'effect'

import type {
  QueryExecuteResult,
  RunOptions,
  TransactionSettings,
  TransactionStatus,
} from '.'
import type { DriverError } from '../errors/errors'

export class Executor extends Context.Service<
  Executor,
  {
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
>()('connection/Executor') {}

export type QueryExecutor = {
  [Method in keyof typeof Executor.Service]: (
    args: Parameters<(typeof Executor.Service)[Method]>[0]
  ) => Promise<Effect.Success<ReturnType<(typeof Executor.Service)[Method]>>>
}
