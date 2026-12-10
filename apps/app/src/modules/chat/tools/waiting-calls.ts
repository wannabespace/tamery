import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { failureMessage } from '@tamery/chat/abort'
import { omit } from '@tamery/shared/utils'
import { Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { posthog } from '~/core/analytics/posthog'

import { toolCallClaims } from '../session/chat-client'

export interface WaitingCall<Input = unknown> {
  input: Input
  toolCallId: string
  toolName: string
}

export const runningCallsStore = createStore<Record<string, true>>({})

// WARN(cast): The SDK types `addToolOutput` over static tools only; it finds any call by its id at runtime.
const answer = (
  chat: Chat<AppUIMessage>,
  { toolCallId, toolName }: WaitingCall,
  result: { errorText: string } | { output: unknown }
) => {
  void chat.addToolOutput({
    ...result,
    ...('errorText' in result && { state: 'output-error' }),
    tool: toolName,
    toolCallId,
  } as never)
}

export const decideCall = Effect.fn(function* decideCall<R>({
  approved,
  byUser = true,
  call,
  chat,
  declined,
  event,
  properties,
  run,
  tool,
  transcript,
}: {
  approved: boolean
  byUser?: boolean
  call: WaitingCall
  chat: Chat<AppUIMessage>
  declined: string
  event: string
  properties?: Record<string, unknown>
  run: Effect.Effect<unknown, unknown, R>
  tool: string
  transcript: AppUIMessage[]
}) {
  if (
    !toolCallClaims.decide(chat, call.toolCallId, transcript) ||
    !(yield* toolCallClaims.claim(
      chat.id,
      call.toolCallId,
      call.toolName,
      byUser
    ))
  ) {
    return
  }
  posthog.capture(event, { ...properties, approved })
  if (!approved) {
    answer(chat, call, { errorText: declined })
    return
  }
  runningCallsStore.set((calls) => ({ ...calls, [call.toolCallId]: true }))
  const result = yield* Effect.exit(run).pipe(
    Effect.ensuring(
      Effect.sync(() =>
        runningCallsStore.set((calls) => omit(calls, [call.toolCallId]))
      )
    )
  )
  posthog.capture('ai_chat_tool_run', {
    success: Exit.isSuccess(result),
    tool,
  })
  answer(
    chat,
    call,
    Exit.isSuccess(result)
      ? { output: result.value }
      : { errorText: failureMessage(result.cause) }
  )
})
