import { createEvents } from '~/rpc/sync'

import { chatsMessagesChannel } from '../publishers'
import { ChatRpcs } from '../rpcs'

export const chatMessageEventsHandler = ChatRpcs.toLayerHandler(
  'ChatMessageEvents',
  createEvents(chatsMessagesChannel)
)
