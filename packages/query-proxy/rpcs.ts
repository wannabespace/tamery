import { Dialect } from '@tamery/shared/enums/connection-type'
import { OutputValues } from '@tamery/shared/rpc'
import { Schema, Struct, Tuple } from 'effect'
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

/** WARN(contract): Both ends build it with the same `error`, which lists every failure the server's resolvers can produce beside `DriverFailed`. */
export const makeQueryRpcs = <Error extends Schema.Top>(error: Error) => {
  const errors = Schema.Union([DriverFailed, error])
  const dialect = { dialect: Schema.Enum(Dialect) }
  const onDialect = Tuple.map(Schema.fieldsAssign(dialect))
  const InTransaction = inTransaction.mapFields(Struct.assign(dialect))
  return RpcGroup.make(
    Rpc.make('BeginTransaction', {
      error: errors,
      payload: QueryPayloads.beginTransaction.mapMembers(onDialect),
      success: Transaction,
    }),
    Rpc.make('CancelQuery', {
      error: errors,
      payload: QueryPayloads.cancel.mapMembers(onDialect),
    }),
    Rpc.make('CommitTransaction', { error: errors, payload: InTransaction }),
    Rpc.make('ExecuteQuery', {
      error: errors,
      payload: QueryPayloads.execute.mapMembers(onDialect),
      success: QueryExecuteResult,
    }),
    Rpc.make('ExecuteTransactionQuery', {
      error: errors,
      payload: QueryPayloads.executeTransaction.mapFields(
        Struct.assign(dialect)
      ),
      success: QueryExecuteResult,
    }),
    Rpc.make('GetTransactionStatus', {
      error: errors,
      payload: InTransaction,
      success: Schema.Literals(['ended', 'failed', 'open']),
    }),
    Rpc.make('OpenSession', {
      error: errors,
      payload: QueryPayloads.openSession.mapMembers(onDialect),
      success: Transaction,
    }),
    Rpc.make('RollbackTransaction', { error: errors, payload: InTransaction })
  )
}
