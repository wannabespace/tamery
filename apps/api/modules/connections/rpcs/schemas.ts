import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { ConnectionType, Provider } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Schema } from 'effect'

import { RowFields } from '../../../rpc/schemas'

export const Connection = Schema.Struct({
  ...RowFields,
  color: Schema.NullOr(Schema.String),
  isPasswordExists: Schema.Boolean,
  label: Schema.NullOr(Schema.String),
  name: Schema.String,
  provider: Schema.NullOr(Schema.Enum(Provider)),
  syncType: Schema.Enum(SyncType),
  type: Schema.Enum(ConnectionType),
  userId: Schema.NullOr(Schema.String),
  workspaceId: Schema.String,
})

export const ConnectionResource = Schema.Struct({
  ...RowFields,
  connectionId: Schema.String,
  name: Schema.NullOr(Schema.String),
})

export const NoteText = Schema.String.check(
  Schema.isMaxLength(SCHEMA_NOTE_LIMIT)
)

export const SchemaNote = Schema.Struct({
  ...RowFields,
  column: Schema.NullOr(Schema.String),
  connectionResourceId: Schema.String,
  note: Schema.String,
  schema: Schema.NullOr(Schema.String),
  table: Schema.NullOr(Schema.String),
  userId: Schema.String,
})
