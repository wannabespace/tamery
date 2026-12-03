import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'
import { NoteText, SchemaNote } from './schemas'

export const UpdateSchemaNote = Rpc.make('UpdateSchemaNote', {
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optionalKey(NoteText) },
  success: SchemaNote,
}).middleware(Auth)
