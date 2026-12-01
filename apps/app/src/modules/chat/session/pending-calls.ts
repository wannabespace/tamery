import type { AppUIMessage } from '@tamery/ai/message'
import { isToolUIPart } from 'ai'

import type { ChatToolPart } from '../tools/chat-tool-types'
import { awaitsUser } from '../tools/chat-tool-types'
import { toolCallClaims } from '../tools/tool-call-claim'

// WARN(contract): The server stores a stop on the user message, so a reload still finds it; the paused banner and every resume read this one predicate.
export const isTurnStopped = (
  transcript: AppUIMessage[],
  stoppedId: string | undefined
) => {
  const lastMessage = transcript.at(-1)
  return (
    !!lastMessage &&
    (lastMessage.id === stoppedId ||
      !!transcript.findLast(({ role }) => role === 'user')?.metadata?.stopped)
  )
}

// WARN(race): Eligibility is per call: a takeover seeds the whole step into the live transcript, and a sibling read another window still holds must keep retrying.
export const getPendingCalls = ({
  held,
  isStopped,
  status,
  transcript,
}: {
  held: Record<string, string>
  isStopped: boolean
  status: string
  transcript: AppUIMessage[]
}) => {
  const lastMessage = transcript.at(-1)
  const pending =
    lastMessage?.role === 'assistant' &&
    !isStopped &&
    !lastMessage.metadata?.capped
      ? lastMessage.parts.filter(
          (part): part is ChatToolPart =>
            isToolUIPart(part) &&
            part.type !== 'dynamic-tool' &&
            part.state === 'input-available' &&
            !awaitsUser(part)
        )
      : []
  return {
    orphaned:
      status === 'ready'
        ? pending.filter(
            (part) =>
              !held[part.toolCallId] &&
              !toolCallClaims.isDecided(part.toolCallId)
          )
        : [],
    unreachable: pending.filter((part) => held[part.toolCallId]),
  }
}
