import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { ChatRow } from './schemas'

export const SyncChats = makeRpc('SyncChats', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatRow)),
}).middleware(Auth)
