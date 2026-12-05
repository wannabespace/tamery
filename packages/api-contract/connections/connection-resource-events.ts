import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { ConnectionResource } from './schemas'

export const ConnectionResourceEvents = makeRpc('ConnectionResourceEvents', {
  stream: true,
  success: SyncChange(ConnectionResource),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
