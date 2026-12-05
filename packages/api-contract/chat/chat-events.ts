import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { ChatRow } from './schemas'

export const ChatEvents = makeRpc('ChatEvents', {
  stream: true,
  success: SyncChange(ChatRow),
}).middleware(Auth)
