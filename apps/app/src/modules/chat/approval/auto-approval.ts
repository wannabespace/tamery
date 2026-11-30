import type { Chat } from '@ai-sdk/react'
import type { StatementVerdict } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { safeStorage } from '@tamery/shared/safe-storage'
import { omit, silently } from '@tamery/shared/utils'
import { Effect, Result } from 'effect'
import { createStore } from 'seitu'

import { agentDatabase } from '~/core/agent/database'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { approvalModeValue } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { toolCallClaims } from '../tools/tool-call-claim'

type AutoApproval = 'checking' | 'run'

export const autoApprovalsStore = createStore<Record<string, AutoApproval>>({})

// WARN: Cancel the estimate before a run: the pool holds one connection.
export const estimateKey = (toolCallId: string) => [
  'agent-estimate',
  toolCallId,
]

const verdicts = new Map<string, StatementVerdict>()

export const getJudgedVerdict = (toolCallId: string) => verdicts.get(toolCallId)

const setApproval = (toolCallId: string, approval: AutoApproval) =>
  autoApprovalsStore.set((approvals) => ({
    ...approvals,
    [toolCallId]: approval,
  }))

const forget = (toolCallId: string) =>
  autoApprovalsStore.set((approvals) => omit(approvals, [toolCallId]))

export const autoApprove = async ({
  chat,
  connectionResourceId,
  input,
  toolCallId,
  transcript,
}: {
  chat: Chat<AppUIMessage>
  connectionResourceId: string
  input: ChatTools['execute']['input']
  toolCallId: string
  transcript: AppUIMessage[]
}) => {
  // WARN: A statement using a safe storage entry waits for the user's Run even in Auto: never judged, skipped or run here.
  if (
    approvalModeValue.get() !== 'auto' ||
    toolCallId in autoApprovalsStore.get() ||
    toolCallClaims.isDecided(toolCallId) ||
    safeStorage.names(input.statement).length > 0
  ) {
    return
  }
  setApproval(toolCallId, 'checking')
  if (!(await toolCallClaims.claim(chat.id, toolCallId, 'execute'))) {
    forget(toolCallId)
    return
  }
  const signal = chatToolRuns.signal(chat.id)
  const run = async () => {
    setApproval(toolCallId, 'run')
    await queryClient.cancelQueries({ queryKey: estimateKey(toolCallId) })
    await silently(() =>
      chatToolRuns.write({
        approved: true,
        chat,
        connectionResourceId,
        input,
        toolCallId,
        transcript,
      })
    )
  }
  const write = await Effect.runPromise(
    Effect.tryPromise(() => agentDatabase.prepareWrite(input)).pipe(
      Effect.result
    )
  )
  if (Result.isFailure(write)) {
    await run()
    return
  }
  const { additive, connection, kind } = write.success
  const verdict = await orpc.ai.judgeStatement
    .call(
      { chatId: chat.id, toolCallId },
      { context: { silent: true }, signal }
    )
    .catch(() => null)
  if (verdict) {
    verdicts.set(toolCallId, verdict)
  }
  let outcome = verdict ? 'skip' : 'none'
  if (verdict?.autoRun) {
    outcome = 'run'
  }
  posthog.capture('ai_chat_write_judged', {
    additive,
    destructive: kind === 'destructive',
    dialect: getDialect(connection.type),
    judge: verdict?.judge ?? null,
    outcome,
    probability: verdict?.judge === 'jev' ? verdict.probability : null,
  })
  if (signal.aborted) {
    forget(toolCallId)
    return
  }
  if (verdict?.autoRun) {
    await run()
    return
  }
  forget(toolCallId)
  void chatToolRuns.skip({ chat, toolCallId, transcript })
}
