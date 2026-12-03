import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { SavedQuery } from './create-saved-query'

export const SavedQueryEvents = Rpc.make('SavedQueryEvents', {
  stream: true,
  success: Schema.Union([SyncChange(SavedQuery), KeepAlive]),
}).middleware(Auth)
