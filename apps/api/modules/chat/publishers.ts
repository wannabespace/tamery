import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { ChatMessagePartRow, ChatMessageRow, ChatRow } from './rpcs/schemas'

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
