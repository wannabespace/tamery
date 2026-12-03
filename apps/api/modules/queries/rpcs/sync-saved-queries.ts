import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { SavedQuery } from './schemas'

export const SyncSavedQueries = Rpc.make('SyncSavedQueries', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(SavedQuery))),
}).middleware(Auth)
