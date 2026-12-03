import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { SavedQuery } from './create-saved-query'

export const SavedQueryEvents = Rpc.make('SavedQueryEvents', {
  stream: true,
  success: SyncChange(SavedQuery),
}).middleware(Auth)
