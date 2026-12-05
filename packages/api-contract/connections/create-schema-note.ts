import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { NullableString, Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { NoteText, SchemaNote } from './schemas'

export const CreateSchemaNote = makeRpc('CreateSchemaNote', {
  error: ConnectionResourceNotFound,
  payload: {
    column: NullableString,
    connectionResourceId: Uuid,
    createdAt: Schema.optional(Schema.Date),
    id: Schema.optional(Uuid),
    note: NoteText,
    schema: NullableString,
    table: NullableString,
  },
  success: Schema.UndefinedOr(SchemaNote),
}).middleware(Auth)
