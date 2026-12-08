import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { useEffect, useEffectEvent } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { runtime } from '~/core/runtime/runtime'

import type { ChatToolPart } from '../tools/chat-tool-types'
import { chatToolRuns } from '../tools/chat-tools'
import { heldToolCallsStore, toolCallClaims } from '../tools/tool-call-claim'
import { getPendingCalls } from './pending-calls'

const RESUME_RETRY_MS = 20_000

export const usePendingCalls = ({
  chat,
  connectionResourceId,
  isStopped,
  status,
  transcript,
}: {
  chat: Chat<AppUIMessage>
  connectionResourceId: string
  isStopped: boolean
  status: string
  transcript: AppUIMessage[]
}) => {
  const held = useSubscription(heldToolCallsStore)
  const { orphaned, unreachable } = getPendingCalls({
    held,
    isStopped,
    status,
    transcript,
  })

  const resume = (parts: ChatToolPart[], retry = false) => {
    for (const part of parts) {
      void runtime.runPromise(
        chatToolRuns.resume({
          chat,
          connectionResourceId,
          part,
          retry,
          transcript,
        })
      )
    }
  }
  const resumeOrphaned = useEffectEvent(() => resume(orphaned))
  const orphanedIds = orphaned.map((part) => part.toolCallId).join(',')
  // WARN(race): Retries until the window holding a read's claim is gone; a live window renews its claim, so a read never runs twice, and any other call is held at once.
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
      resume(unreachable, true)
    },
  }
}
