import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { SavedQuery } from './schemas'

export const SavedQueryEvents = makeRpc('SavedQueryEvents', {
  stream: true,
  success: SyncChange(SavedQuery),
}).middleware(Auth)
