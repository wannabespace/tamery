import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'

import { awaitsUser } from '../tools/chat-tool-types'

export type ChatStatus = ChatTools['message_chat']['output']['status']

export const getChatStatus = ({
  errored,
  messages,
  running,
}: {
  errored: boolean
  messages: Pick<AppUIMessage, 'metadata' | 'parts' | 'role'>[]
  running: boolean
}): ChatStatus => {
  if (running) {
    return 'running'
  }
  if (errored) {
    return 'failed'
  }
  // WARN(contract): A stop is stored on the user message, so the partial answer after it is still a stopped turn.
  if (messages.findLast(({ role }) => role === 'user')?.metadata?.stopped) {
    return 'stopped'
  }
  const last = messages.at(-1)
  if (last?.role === 'user') {
    return 'failed'
  }
  return last?.parts.some(awaitsUser) ? 'waiting' : 'done'
}
