import { createEvents } from '~/rpc/sync'

import { chatsMessagesPartsChannel } from '../publishers'
import { ChatRpcs } from '../rpcs'

export const chatMessagePartEventsHandler = ChatRpcs.toLayerHandler(
  'ChatMessagePartEvents',
  createEvents(chatsMessagesPartsChannel)
)
