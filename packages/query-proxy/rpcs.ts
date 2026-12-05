import { Dialect } from '@tamery/shared/enums/connection-type'
import { OutputValues, RpcDefect } from '@tamery/shared/rpc'
import { Effect, pipe, Record, Schema, Struct, Tuple } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { DriverFailed } from './errors'

const withConnection = <Fields extends Schema.Struct.Fields>(fields: Fields) =>
  Schema.Union([
    Schema.Struct({
      ...fields,
      connectionString: Schema.String,
      dialect: Schema.Enum(Dialect),
    }),
    Schema.Struct({
      ...fields,
      connectionId: Schema.String,
      dialect: Schema.Enum(Dialect),
      resourceName: Schema.optional(Schema.NullOr(Schema.String)),
    }),
    Schema.Struct({
      ...fields,
      dialect: Schema.Enum(Dialect),
      resourceId: Schema.String,
    }),
  ])

const runOptions = {
  maxRows: Schema.optional(Schema.Number),
  queryId: Schema.optional(Schema.String),
}

const inTransaction = { dialect: Schema.Enum(Dialect), txId: Schema.String }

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

export const BeginTransaction = Rpc.make('BeginTransaction', {
  defect: RpcDefect,
  payload: withConnection({
    accessMode: Schema.optional(Schema.String),
    isolationLevel: Schema.optional(Schema.String),
  }),
  success: Transaction,
})

export const CancelQuery = Rpc.make('CancelQuery', {
  defect: RpcDefect,
  payload: withConnection({ queryId: Schema.String }),
})

export const CommitTransaction = Rpc.make('CommitTransaction', {
  defect: RpcDefect,
  payload: inTransaction,
})

export const ExecuteQuery = Rpc.make('ExecuteQuery', {
  defect: RpcDefect,
  payload: withConnection({
    ...runOptions,
    query: Schema.String,
    values: Schema.optional(OutputValues),
  }),
  success: QueryExecuteResult,
})

export const ExecuteTransactionQuery = Rpc.make('ExecuteTransactionQuery', {
  defect: RpcDefect,
  payload: {
    ...runOptions,
    ...inTransaction,
    query: Schema.String,
    values: OutputValues,
  },
  success: QueryExecuteResult,
})

export const GetTransactionStatus = Rpc.make('GetTransactionStatus', {
  defect: RpcDefect,
  payload: inTransaction,
  success: Schema.Literals(['ended', 'failed', 'open']),
})

export const OpenSession = Rpc.make('OpenSession', {
  defect: RpcDefect,
  payload: withConnection({}),
  success: Transaction,
})

export const RollbackTransaction = Rpc.make('RollbackTransaction', {
  defect: RpcDefect,
  payload: inTransaction,
})

export type ConnectionInput = Rpc.Payload<typeof OpenSession>

/** WARN(contract): Both ends build it with the same `error`, which lists every failure the server's resolvers can produce beside `DriverFailed`. */
export const makeQueryRpcs = <Error extends Schema.Top>(error: Error) => {
  const errors = Schema.Union([DriverFailed, error])
  return RpcGroup.make(
    BeginTransaction.setError(errors),
    CancelQuery.setError(errors),
    CommitTransaction.setError(errors),
    ExecuteQuery.setError(errors),
    ExecuteTransactionQuery.setError(errors),
    GetTransactionStatus.setError(errors),
    OpenSession.setError(errors),
    RollbackTransaction.setError(errors)
  )
}

// WARN(deprecated): Only 0.x legacy oRPC uses this and everything below; remove after 2027-01.
const oldBigints = (value: unknown, dialect: Dialect): unknown => {
  if (typeof value === 'bigint') {
    return dialect === Dialect.MySQL ? value.toString() : Number(value)
  }
  if (Array.isArray(value)) {
    return value.map((item) => oldBigints(item, dialect))
  }
  return typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
    ? pipe(
        value as Record<string, unknown>,
        Record.map((item) => oldBigints(item, dialect))
      )
    : value
}

const JSON_ONLY_BIGINTS = new Set([Dialect.MySQL, Dialect.Postgres])

/** WARN(contract): Old apps got a big json integer rounded, or as mysql2's digit string; the Postgres and MySQL drivers make a bigint only from json. */
export const legacyRows = (
  rows: readonly (readonly unknown[])[],
  dialect: Dialect
) =>
  rows.map((row) =>
    row.map((cell) =>
      typeof cell === 'object' ||
      (typeof cell === 'bigint' && JSON_ONLY_BIGINTS.has(dialect))
        ? oldBigints(cell, dialect)
        : cell
    )
  )

export const legacyQueryResult = (
  output: typeof QueryExecuteResult.Type,
  dialect: Dialect
): typeof QueryExecuteResult.Type => ({
  ...output,
  result: output.result.map((set) => ({
    ...set,
    rows: legacyRows(set.rows, dialect),
  })),
})

/** WARN(contract): Old clients name the dialect in the path, never the payload, and call each rpc by its old method name. */
export const legacyQueryPayloads = (dialect: Dialect) => {
  const fromPath = {
    dialect: Schema.Literal(dialect).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed(dialect))
    ),
  }
  const onMembers = Tuple.map(Schema.fieldsAssign(fromPath))
  const onFields = Struct.assign(fromPath)
  return {
    beginTransaction: BeginTransaction.payloadSchema.mapMembers(onMembers),
    cancel: CancelQuery.payloadSchema.mapMembers(onMembers),
    commitTransaction: CommitTransaction.payloadSchema.mapFields(onFields),
    execute: ExecuteQuery.payloadSchema.mapMembers(onMembers),
    executeTransaction:
      ExecuteTransactionQuery.payloadSchema.mapFields(onFields),
    openSession: OpenSession.payloadSchema.mapMembers(onMembers),
    rollbackTransaction: RollbackTransaction.payloadSchema.mapFields(onFields),
    transactionStatus: GetTransactionStatus.payloadSchema.mapFields(onFields),
  }
}
