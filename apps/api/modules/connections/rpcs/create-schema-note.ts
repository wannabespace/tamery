import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { NullableString, Uuid } from '../../../rpc/schemas'
import { NoteText, SchemaNote } from './schemas'

export const CreateSchemaNote = Rpc.make('CreateSchemaNote', {
  defect: RpcDefect,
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
