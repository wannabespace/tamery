import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

export const RowFields = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
}

export const SyncChange = <S extends Schema.Top>(value: S) =>
  Schema.Union([
    Schema.Struct({ type: Schema.Literals(['insert', 'update']), value }),
    Schema.Struct({ key: Schema.String, type: Schema.Literal('delete') }),
  ])

export const SyncPayload = Schema.Array(
  Schema.Struct({ id: Uuid7, updatedAt: Schema.Date })
)
