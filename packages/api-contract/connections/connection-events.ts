import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { Connection } from './schemas'

export const ConnectionEvents = makeRpc('ConnectionEvents', {
  stream: true,
  success: SyncChange(Connection),
}).middleware(Auth)
