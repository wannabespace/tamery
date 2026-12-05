import { ChatRpcs } from '@tamery/api-contract/chat'

import { createEvents } from '~/rpc/sync'

import { chatsChannel } from '../publishers'

export const chatEventsHandler = ChatRpcs.toLayerHandler(
  'ChatEvents',
  createEvents(chatsChannel)
)
