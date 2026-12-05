import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { NoteText, SchemaNote } from './schemas'

export const UpdateSchemaNote = Rpc.make('UpdateSchemaNote', {
  defect: RpcDefect,
  error: SchemaNoteNotFound,
  payload: { id: Uuid, note: Schema.optional(NoteText) },
  success: SchemaNote,
}).middleware(Auth)
