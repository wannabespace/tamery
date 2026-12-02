import type { Chat } from '@ai-sdk/react'
import type { StatementVerdict } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { safeStorage } from '@tamery/shared/safe-storage'
import { omit } from '@tamery/shared/utils'
import { Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { agentDatabase } from '~/core/agent/database'
import { untilAborted } from '~/lib/abort'
import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'
import { queryClient } from '~/lib/query-client'

import { isTurnStopped } from '../session/pending-calls'
import { approvalModeValue } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { toolCallClaims } from '../tools/tool-call-claim'

type AutoApproval = 'checking' | 'run'

export const autoApprovalsStore = createStore<Record<string, AutoApproval>>({})

// WARN(race): Cancel the estimate before a run: the pool holds one connection.
export const estimateKey = (toolCallId: string) => [
  'agent-estimate',
  toolCallId,
]

const verdicts = new Map<string, StatementVerdict | null>()

const isSettled = (toolCallId: string) =>
  toolCallId in autoApprovalsStore.get() ||
  verdicts.has(toolCallId) ||
  toolCallClaims.isDecided(toolCallId)

export const getJudgedVerdict = (toolCallId: string) =>
  verdicts.get(toolCallId) ?? undefined

const setApproval = (toolCallId: string, approval: AutoApproval) =>
  autoApprovalsStore.set((approvals) => ({
    ...approvals,
    [toolCallId]: approval,
  }))

const forget = (toolCallId: string) =>
  autoApprovalsStore.set((approvals) => omit(approvals, [toolCallId]))

export const autoApprove = Effect.fn(function* autoApprove({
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
}) {
  // WARN(security): A statement using a safe storage entry waits for the user's Run even in Auto: never judged, skipped or run here.
  if (
    approvalModeValue.get() !== 'auto' ||
    isSettled(toolCallId) ||
    isTurnStopped(transcript, chatToolRuns.isStopped(chat.id)) ||
    safeStorage.names(input.statement).length > 0
  ) {
    return
  }
  setApproval(toolCallId, 'checking')
  const signal = chatToolRuns.signal(chat.id)
  const run = Effect.suspend(() => {
    setApproval(toolCallId, 'run')
    return Effect.promise(() =>
      queryClient.cancelQueries({ queryKey: estimateKey(toolCallId) })
    ).pipe(
      Effect.andThen(
        chatToolRuns
          .write({
            approved: true,
            byUser: false,
            chat,
            connectionResourceId,
            input,
            toolCallId,
            transcript,
          })
          .pipe(Effect.catchCause(() => Effect.void))
      )
    )
  })
  const write = yield* Effect.exit(agentDatabase.prepareWrite(input))
  // WARN(security): A statement that cannot be prepared is never run unjudged; `chatToolRuns.answer` fails it, and a passing failure is retried on the next render.
  if (Exit.isFailure(write)) {
    forget(toolCallId)
    return
  }
  const { additive, connection, kind } = write.value
  const verdict = yield* api.ai
    .judgeStatement({ chatId: chat.id, toolCallId })
    .pipe(
      Effect.provideService(SilentFailures, true),
      Effect.raceFirst(untilAborted(signal)),
      Effect.catchCause(() => Effect.succeed(null))
    )
  verdicts.set(toolCallId, verdict)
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
  // WARN(race): Judged unclaimed (`write` and `skip` claim): a statement the judge cannot rate waits for Run that any window or a reload can give.
  if (signal.aborted || !verdict) {
    forget(toolCallId)
    return
  }
  if (verdict.autoRun) {
    return yield* run
  }
  forget(toolCallId)
  yield* Effect.forkDetach(
    chatToolRuns.skip({ chat, input, toolCallId, transcript }),
    {
      startImmediately: true,
    }
  )
})
