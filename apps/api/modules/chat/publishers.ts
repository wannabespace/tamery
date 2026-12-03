import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { ChatRow } from './rpcs/chat-events'
import { ChatMessageRow } from './rpcs/chat-message-events'
import { ChatMessagePartRow } from './rpcs/chat-message-part-events'

export const chatsChannel = Publisher.channel(
  'publisher:chats',
  SyncChange(ChatRow)
)

export const chatsMessagesChannel = Publisher.channel(
  'publisher:chats-messages',
  SyncChange(ChatMessageRow)
)

export const chatsMessagesPartsChannel = Publisher.channel(
  'publisher:chats-messages-parts',
  SyncChange(ChatMessagePartRow)
)
