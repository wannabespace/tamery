import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { NullableString, Row } from './create-connection'
import { Uuid } from './update-connection'

export const NoteText = Schema.String.check(
  Schema.isMaxLength(SCHEMA_NOTE_LIMIT)
)

export const SchemaNote = Schema.Struct({
  ...Row,
  column: Schema.NullOr(Schema.String),
  connectionResourceId: Schema.String,
  note: Schema.String,
  schema: Schema.NullOr(Schema.String),
  table: Schema.NullOr(Schema.String),
  userId: Schema.String,
})

export const CreateSchemaNote = Rpc.make('CreateSchemaNote', {
  error: ConnectionResourceNotFound,
  payload: {
    column: NullableString,
    connectionResourceId: Uuid,
    createdAt: Schema.optionalKey(Schema.Date),
    id: Schema.optionalKey(Uuid),
    note: NoteText,
    schema: NullableString,
    table: NullableString,
  },
  success: Schema.UndefinedOr(SchemaNote),
}).middleware(Auth)
