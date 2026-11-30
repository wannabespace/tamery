import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'

import { awaitsUser } from '../tools/chat-tool-types'

export type ChatStatus = ChatTools['message_chat']['output']['status']

export const getChatStatus = ({
  errored,
  last,
  running,
}: {
  errored: boolean
  last: Pick<AppUIMessage, 'metadata' | 'parts' | 'role'> | null
  running: boolean
}): ChatStatus => {
  if (running) {
    return 'running'
  }
  if (errored) {
    return 'failed'
  }
  if (last?.metadata?.stopped) {
    return 'stopped'
  }
  if (last?.role === 'user') {
    return 'failed'
  }
  return last?.parts.some(awaitsUser) ? 'waiting' : 'done'
}
