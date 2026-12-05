import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { NoteText, SchemaNote } from './schemas'

export const UpdateSchemaNote = makeRpc('UpdateSchemaNote', {
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optional(NoteText) },
  success: SchemaNote,
}).middleware(Auth)
