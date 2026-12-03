import { createEvents } from '~/rpc/sync'

import { chatsChannel } from '../publishers'
import { ChatRpcs } from '../rpcs'

export const chatEventsHandler = ChatRpcs.toLayerHandler(
  'ChatEvents',
  createEvents(chatsChannel)
)
