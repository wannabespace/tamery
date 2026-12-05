import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { SchemaNote } from './schemas'

export const SyncSchemaNotes = makeRpc('SyncSchemaNotes', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(SchemaNote)),
}).middleware(Auth)
