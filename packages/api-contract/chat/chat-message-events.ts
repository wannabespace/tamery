import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { ChatMessageRow } from './schemas'

export const ChatMessageEvents = makeRpc('ChatMessageEvents', {
  stream: true,
  success: SyncChange(ChatMessageRow),
}).middleware(Auth)
