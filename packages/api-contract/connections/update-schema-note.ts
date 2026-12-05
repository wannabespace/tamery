import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { NoteText, SchemaNote } from './schemas'

export const UpdateSchemaNote = makeRpc('UpdateSchemaNote', {
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optional(NoteText) },
  success: SchemaNote,
}).middleware(Auth)
