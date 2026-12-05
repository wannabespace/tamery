import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { Connection } from './schemas'

export const ConnectionEvents = makeRpc('ConnectionEvents', {
  stream: true,
  success: SyncChange(Connection),
}).middleware(Auth)
