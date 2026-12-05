import { ChatRpcs } from '@tamery/api-contract/chat'

import { createEvents } from '~/rpc/sync'

import { chatsMessagesChannel } from '../publishers'

export const chatMessageEventsHandler = ChatRpcs.toLayerHandler(
  'ChatMessageEvents',
  createEvents(chatsMessagesChannel)
)
