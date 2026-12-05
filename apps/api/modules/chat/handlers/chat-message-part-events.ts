import { ChatRpcs } from '@tamery/api-contract/chat'

import { createEvents } from '~/rpc/sync'

import { chatsMessagesPartsChannel } from '../publishers'

export const chatMessagePartEventsHandler = ChatRpcs.toLayerHandler(
  'ChatMessagePartEvents',
  createEvents(chatsMessagesPartsChannel)
)
