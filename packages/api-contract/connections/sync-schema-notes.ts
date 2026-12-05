import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { SchemaNote } from './schemas'

export const SyncSchemaNotes = makeRpc('SyncSchemaNotes', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(SchemaNote)),
}).middleware(Auth)
