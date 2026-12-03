import { chats } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { ChatRpcs } from '../rpcs'
import { ChatRow } from '../rpcs/chat-events'

export const syncChatsHandler = ChatRpcs.toLayerHandler(
  'SyncChats',
  createUserScopedSync(chats, ChatRow)
)
