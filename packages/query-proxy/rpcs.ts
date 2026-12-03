import { Dialect } from '@tamery/shared/enums/connection-type'
import { OutputValues } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { DriverFailed } from './errors'

const withConnection = <Fields extends Schema.Struct.Fields>(fields: Fields) =>
  Schema.Union([
    Schema.Struct({ ...fields, connectionString: Schema.String }),
    Schema.Struct({
      ...fields,
      connectionId: Schema.String,
      resourceName: Schema.optional(Schema.NullOr(Schema.String)),
    }),
    Schema.Struct({ ...fields, resourceId: Schema.String }),
  ])

const runOptions = {
  maxRows: Schema.optional(Schema.Number),
  queryId: Schema.optional(Schema.String),
}

const inTransaction = Schema.Struct({ txId: Schema.String })

export const QueryPayloads = {
  beginTransaction: withConnection({
    accessMode: Schema.optional(Schema.String),
    isolationLevel: Schema.optional(Schema.String),
  }),
  cancel: withConnection({ queryId: Schema.String }),
  commitTransaction: inTransaction,
  execute: withConnection({
    ...runOptions,
    query: Schema.String,
    values: Schema.optional(OutputValues),
  }),
  executeTransaction: Schema.Struct({
    ...runOptions,
    query: Schema.String,
    txId: Schema.String,
    values: OutputValues,
  }),
  openSession: withConnection({}),
  rollbackTransaction: inTransaction,
  transactionStatus: inTransaction,
}

export type ConnectionInput = typeof QueryPayloads.openSession.Type

const Transaction = Schema.Struct({ txId: Schema.String })

const QueryExecuteResult = Schema.Struct({
  duration: Schema.Number,
  result: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        affectedRows: Schema.NullOr(Schema.Number),
        columns: Schema.mutable(Schema.Array(Schema.String)),
        rows: Schema.mutable(Schema.Array(OutputValues)),
        truncated: Schema.Boolean,
      })
    )
  ),
})

const dialectRpcs = <D extends Dialect, Error extends Schema.Top>(
  dialect: D,
  error: Error
) =>
  [
    Rpc.make(`query.${dialect}.beginTransaction`, {
      error,
      payload: QueryPayloads.beginTransaction,
      success: Transaction,
    }),
    Rpc.make(`query.${dialect}.cancel`, {
      error,
      payload: QueryPayloads.cancel,
    }),
    Rpc.make(`query.${dialect}.commitTransaction`, {
      error,
      payload: QueryPayloads.commitTransaction,
    }),
    Rpc.make(`query.${dialect}.execute`, {
      error,
      payload: QueryPayloads.execute,
      success: QueryExecuteResult,
    }),
    Rpc.make(`query.${dialect}.executeTransaction`, {
      error,
      payload: QueryPayloads.executeTransaction,
      success: QueryExecuteResult,
    }),
    Rpc.make(`query.${dialect}.openSession`, {
      error,
      payload: QueryPayloads.openSession,
      success: Transaction,
    }),
    Rpc.make(`query.${dialect}.rollbackTransaction`, {
      error,
      payload: QueryPayloads.rollbackTransaction,
    }),
    Rpc.make(`query.${dialect}.transactionStatus`, {
      error,
      payload: QueryPayloads.transactionStatus,
      success: Schema.Literals(['ended', 'failed', 'open']),
    }),
  ] as const

/** WARN(contract): Both ends build it with the same `error`, which lists every failure the server's resolvers can produce beside `DriverFailed`. */
export const makeQueryRpcs = <Error extends Schema.Top>(error: Error) => {
  const errors = Schema.Union([DriverFailed, error])
  return RpcGroup.make(
    ...dialectRpcs(Dialect.ClickHouse, errors),
    ...dialectRpcs(Dialect.DuckDB, errors),
    ...dialectRpcs(Dialect.MongoDB, errors),
    ...dialectRpcs(Dialect.MSSQL, errors),
    ...dialectRpcs(Dialect.MySQL, errors),
    ...dialectRpcs(Dialect.Oracle, errors),
    ...dialectRpcs(Dialect.Postgres, errors),
    ...dialectRpcs(Dialect.SQLite, errors)
  )
}
