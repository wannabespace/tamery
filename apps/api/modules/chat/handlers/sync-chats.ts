import { ChatRpcs } from '@tamery/api-contract/chat'
import { ChatRow } from '@tamery/api-contract/chat/schemas'
import { chats } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

export const syncChatsHandler = ChatRpcs.toLayerHandler(
  'SyncChats',
  createUserScopedSync(chats, ChatRow)
)
