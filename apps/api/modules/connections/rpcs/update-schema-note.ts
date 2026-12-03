import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { NoteText, SchemaNote } from './create-schema-note'
import { Uuid } from './update-connection'

export const UpdateSchemaNote = Rpc.make('UpdateSchemaNote', {
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optionalKey(NoteText) },
  success: SchemaNote,
}).middleware(Auth)
