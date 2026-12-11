import type { AppUIMessage } from '@tamery/ai/message'
import { awaitsUser } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { isToolUIPart } from 'ai'

export type ChatStatus = ChatTools['message_chat']['output']['status']

type Message = Pick<AppUIMessage, 'parts' | 'role'>

export const lastStep = (message: Pick<AppUIMessage, 'parts'>) =>
  message.parts.slice(
    message.parts.findLastIndex((part) => part.type === 'step-start') + 1
  )

export const getTurnEnd = ({
  isAbort,
  isError,
  message,
}: {
  isAbort: boolean
  isError: boolean
  message: Message | undefined
}): Exclude<ChatStatus, 'running'> | null => {
  if (isError) {
    return 'failed'
  }
  if (isAbort) {
    return 'stopped'
  }
  if (message?.role === 'user') {
    return 'failed'
  }
  if (message?.parts.some(awaitsUser)) {
    return 'waiting'
  }
  return message &&
    lastStep(message).some(
      (part) => isToolUIPart(part) && !part.providerExecuted
    )
    ? null
    : 'done'
}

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
  return (
    getTurnEnd({
      isError: errored,
      // WARN(contract): A stop is stored on the user message, so the partial answer after it is still a stopped turn.
      isAbort: !!messages.findLast(({ role }) => role === 'user')?.metadata
        ?.stopped,
      message: messages.at(-1),
    }) ?? 'done'
  )
}
