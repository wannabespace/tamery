import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { SavedQuery } from './schemas'

export const SyncSavedQueries = makeRpc('SyncSavedQueries', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(SavedQuery)),
}).middleware(Auth)
