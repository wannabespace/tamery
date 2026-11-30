import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isToolUIPart } from 'ai'
import { useEffect, useEffectEvent } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/lib/posthog'

import type { ChatToolPart } from '../tools/chat-tool-types'
import { awaitsUser } from '../tools/chat-tool-types'
import { chatToolRuns } from '../tools/chat-tools'
import { heldToolCallsStore, toolCallClaims } from '../tools/tool-call-claim'

const RESUME_RETRY_MS = 20_000

export const usePendingCalls = ({
  chat,
  connectionResourceId,
  live,
  status,
  stoppedId,
  transcript,
}: {
  chat: Chat<AppUIMessage>
  connectionResourceId: string
  live: AppUIMessage[]
  status: string
  stoppedId: string | undefined
  transcript: AppUIMessage[]
}) => {
  const held = useSubscription(heldToolCallsStore)
  const lastMessage = transcript.at(-1)
  const pending =
    lastMessage?.role === 'assistant' &&
    lastMessage.id !== stoppedId &&
    !lastMessage.metadata?.capped
      ? lastMessage.parts.filter(
          (part): part is ChatToolPart =>
            isToolUIPart(part) &&
            part.type !== 'dynamic-tool' &&
            part.state === 'input-available' &&
            !awaitsUser(part)
        )
      : []
  const unreachable = pending.filter((part) => held[part.toolCallId])
  const orphaned =
    status === 'ready' && !live.some(({ id }) => id === lastMessage?.id)
      ? pending.filter((part) => !held[part.toolCallId])
      : []

  const resume = (parts: ChatToolPart[]) => {
    for (const part of parts) {
      void chatToolRuns.resume({ chat, connectionResourceId, part, transcript })
    }
  }
  const resumeOrphaned = useEffectEvent(() => resume(orphaned))
  const orphanedIds = orphaned.map((part) => part.toolCallId).join(',')
  // WARN: Retries until the window holding a read's claim is gone; a live window renews its claim, so a read never runs twice, and any other call is held at once.
  useEffect(() => {
    if (!orphanedIds) {
      return
    }
    resumeOrphaned()
    const timer = setInterval(resumeOrphaned, RESUME_RETRY_MS)
    return () => clearInterval(timer)
  }, [orphanedIds])

  return {
    held,
    reasons: [
      ...new Set(unreachable.flatMap((part) => held[part.toolCallId] ?? [])),
    ],
    retry: () => {
      posthog.capture('ai_chat_unreachable_retried', {
        calls: unreachable.length,
      })
      toolCallClaims.release(unreachable.map((part) => part.toolCallId))
      resume(unreachable)
    },
  }
}
