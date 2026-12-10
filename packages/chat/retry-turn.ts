import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { omit } from '@tamery/shared/utils'
import { isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai'

import { userMessage } from './user-message'

const hasRunStep = (message: AppUIMessage) =>
  message.parts.some(
    (part) =>
      isToolUIPart(part) &&
      (part.state === 'output-available' || part.state === 'output-error')
  )

export const retryTurn = ({
  chat,
  failed,
  proceed,
  transcript,
}: {
  chat: Pick<Chat<AppUIMessage>, 'messages' | 'regenerate' | 'sendMessage'>
  failed: boolean
  proceed: () => void
  transcript: AppUIMessage[]
}): Promise<void> => {
  if (
    lastAssistantMessageIsCompleteWithToolCalls({ messages: chat.messages })
  ) {
    proceed()
    return chat.sendMessage()
  }
  const last = transcript.at(-1)
  // WARN(contract): Regenerating a turn whose steps already ran (an `execute` included) would run them again.
  if (failed && last?.role === 'assistant' && hasRunStep(last)) {
    return chat.sendMessage(userMessage('Continue'))
  }
  if (chat.messages.length > 0) {
    return chat.regenerate()
  }
  const asked = transcript.findLast(({ role }) => role === 'user')
  return asked
    ? chat.sendMessage({
        ...asked,
        metadata: omit(asked.metadata ?? {}, ['stopped']),
      })
    : Promise.resolve()
}
