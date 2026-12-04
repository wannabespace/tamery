import { ChatRpcs } from '~/modules/chat/rpcs'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(ChatRpcs.accessHandler('SyncChatMessageParts'))
