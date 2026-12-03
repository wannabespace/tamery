import { ChatRpcs } from '~/modules/chat/rpcs'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(
  ChatRpcs.accessHandler('ChatMessagePartEvents')
)
