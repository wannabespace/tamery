import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools, StatementVerdict } from '@tamery/ai/tools'
import { ApiClient } from '@tamery/api-contract/client'
import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { createStore } from 'seitu'

import { posthog } from '~/core/analytics/posthog'

import { inFolder } from '../folder/folder'
import { toolCallClaims } from '../session/chat-client'
import { approvalModeValue } from '../stores'
import type { WaitingCall } from './waiting-calls'
import { decideCall } from './waiting-calls'

export const DECLINED_EDIT = 'The user declined this change to a file.'

export type FileCall =
  | (WaitingCall<ChatTools['delete_file']['input']> & {
      toolName: 'delete_file'
    })
  | (WaitingCall<ChatTools['edit_file']['input']> & { toolName: 'edit_file' })

interface Decision {
  call: FileCall
  chat: Chat<AppUIMessage>
  connectionResourceId: string
  transcript: AppUIMessage[]
}

export const checkingEditsStore = createStore<Record<string, true>>({})
const judged = new Set<string>()

const decide = ({
  auto = false,
  call,
  connectionResourceId,
  ...decision
}: Decision & { approved: boolean; auto?: boolean }) =>
  decideCall({
    ...decision,
    byUser: !auto,
    call,
    declined: DECLINED_EDIT,
    event: 'ai_chat_file_edit_decided',
    properties: { auto, tool: call.toolName },
    run: inFolder<unknown>(connectionResourceId, (folders, connectionId) => {
      const input = { chatId: decision.chat.id, connectionId }
      return call.toolName === 'delete_file'
        ? folders.delete({ ...call.input, ...input })
        : folders.edit({ ...call.input, ...input })
    }),
    tool: call.toolName,
  })

const getOutcome = (verdict: StatementVerdict | null) => {
  if (!verdict) {
    return 'none'
  }
  return verdict.autoRun ? 'run' : 'skip'
}

/** WARN(security): Auto runs a file change only on the server's judge, which reads the stored call; one it cannot rate waits for Run. */
const autoApprove = Effect.fn(function* autoApprove(decision: Decision) {
  const { call, chat } = decision
  if (
    approvalModeValue.get() !== 'auto' ||
    judged.has(call.toolCallId) ||
    toolCallClaims.isDecided(call.toolCallId)
  ) {
    return
  }
  judged.add(call.toolCallId)
  checkingEditsStore.set((calls) => ({ ...calls, [call.toolCallId]: true }))
  const verdict = yield* Effect.andThen(ApiClient, (api) =>
    api.JudgeStatement({ chatId: chat.id, toolCallId: call.toolCallId })
  ).pipe(
    Effect.catchCause(() => Effect.succeed(null)),
    Effect.ensuring(
      Effect.sync(() =>
        checkingEditsStore.set((calls) => omit(calls, [call.toolCallId]))
      )
    )
  )
  posthog.capture('ai_chat_file_edit_judged', {
    judge: verdict?.judge ?? null,
    outcome: getOutcome(verdict),
    tool: call.toolName,
  })
  if (verdict?.autoRun) {
    yield* decide({ ...decision, approved: true, auto: true })
  }
})

export const fileEdits = { autoApprove, decide }
