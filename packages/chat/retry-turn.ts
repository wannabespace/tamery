import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { omit } from '@tamery/shared/utils'
import { isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Effect } from 'effect'

import type { ChatResume } from './instance'
import { userMessage } from './user-message'

const hasRunStep = (message: AppUIMessage) =>
  message.parts.some(
    (part) =>
      isToolUIPart(part) &&
      (part.state === 'output-available' || part.state === 'output-error')
  )

export const retryTurn = Effect.fn(function* retryTurn({
  again = false,
  chat,
  proceed,
  resume,
  transcript,
}: {
  again?: boolean
  chat: Pick<Chat<AppUIMessage>, 'messages' | 'regenerate' | 'sendMessage'>
  proceed: () => void
  resume?: ChatResume
  transcript: AppUIMessage[]
}) {
  const options = resume && { body: { resume } }
  if (
    lastAssistantMessageIsCompleteWithToolCalls({ messages: chat.messages })
  ) {
    proceed()
    return yield* Effect.promise(() => chat.sendMessage(undefined, options))
  }
  const last = transcript.at(-1)
  // WARN(contract): Read from the stored answer, not this window's error, which a restart forgets: regenerating a turn whose steps ran (an `execute` included) runs them again.
  if (!again && last?.role === 'assistant' && hasRunStep(last)) {
    return yield* Effect.promise(() =>
      chat.sendMessage(userMessage('Continue'), options)
    )
  }
  if (chat.messages.length > 0) {
    return yield* Effect.promise(() => chat.regenerate(options))
  }
  const asked = transcript.findLast(({ role }) => role === 'user')
  if (asked) {
    yield* Effect.promise(() =>
      chat.sendMessage(
        { ...asked, metadata: omit(asked.metadata ?? {}, ['stopped']) },
        options
      )
    )
  }
})
