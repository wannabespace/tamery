import {
  ChatMessagePartRow,
  ChatMessageRow,
  ChatRow,
} from '@tamery/api-contract/chat/schemas'
import { SyncChange } from '@tamery/api-contract/schemas'

import { Publisher } from '~/platform/publisher'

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
