import { Schema } from 'effect'

export const SyncChange = <S extends Schema.Top>(value: S) =>
  Schema.Union([
    Schema.Struct({ type: Schema.Literals(['insert', 'update']), value }),
    Schema.Struct({ key: Schema.String, type: Schema.Literal('delete') }),
  ])

export const SyncPayload = Schema.Array(
  Schema.Struct({
    id: Schema.String.check(Schema.isUUID(7)),
    updatedAt: Schema.Date,
  })
)

export const SyncChange = <Value extends Schema.Top>(value: Value) =>
  Schema.Union([
    Schema.Struct({ type: Schema.Literal('insert'), value }),
    Schema.Struct({ type: Schema.Literal('update'), value }),
    Schema.Struct({ key: Schema.String, type: Schema.Literal('delete') }),
  ])
