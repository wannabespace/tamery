import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { SchemaNote } from './create-schema-note'

export const SyncSchemaNotes = Rpc.make('SyncSchemaNotes', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(SchemaNote))),
}).middleware(Auth)
