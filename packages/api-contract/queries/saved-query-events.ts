import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { SavedQuery } from './schemas'

export const SavedQueryEvents = makeRpc('SavedQueryEvents', {
  stream: true,
  success: SyncChange(SavedQuery),
}).middleware(Auth)
