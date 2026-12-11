import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { StatementVerdict, ChatTools } from '@tamery/ai/tools'
import { ApiClient } from '@tamery/api-contract/client'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { getDialect } from '@tamery/shared/enums/connection-type'
import type { ConnectionType } from '@tamery/shared/enums/connection-type'
import { omit } from '@tamery/shared/utils'
import { Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { untilAborted } from './abort'
import type { ToolCallClaims } from './claims'
import { isTurnStopped } from './pending-calls'
import type { ChatToolRuns } from './tool-runs'

export interface ChatApprovalHost<R> {
  approvalMode: () => 'ask' | 'auto'
  awaitsRun?: () => void
  beforeRun: (toolCallId: string) => Effect.Effect<void>
  capture: (event: string, properties?: Record<string, unknown>) => void
  prepareWrite: (input: ChatTools['execute']['input']) => Effect.Effect<
    {
      additive: boolean
      connection: { type: ConnectionType }
      kind: 'destructive' | 'read' | 'write'
    },
    unknown,
    R
  >
  providerId: (chatId: string) => Effect.Effect<string | undefined>
}

export const createAutoApproval = <R>({
  claims,
  host,
  toolRuns,
}: {
  claims: ToolCallClaims
  host: ChatApprovalHost<R>
  toolRuns: ChatToolRuns<R>
}) => {
  type AutoApproval = 'checking' | 'run'

  const autoApprovalsStore = createStore<Record<string, AutoApproval>>({})

  const verdicts = new Map<string, StatementVerdict | null>()

  const isSettled = (toolCallId: string) =>
    toolCallId in autoApprovalsStore.get() ||
    verdicts.has(toolCallId) ||
    claims.isDecided(toolCallId)

  const getJudgedVerdict = (toolCallId: string) =>
    verdicts.get(toolCallId) ?? undefined

  const setApproval = (toolCallId: string, approval: AutoApproval) =>
    autoApprovalsStore.set((approvals) => ({
      ...approvals,
      [toolCallId]: approval,
    }))

  const forget = (toolCallId: string) =>
    autoApprovalsStore.set((approvals) => omit(approvals, [toolCallId]))

  const autoApprove = Effect.fn(function* autoApprove({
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
      host.approvalMode() !== 'auto' ||
      isSettled(toolCallId) ||
      isTurnStopped(transcript, toolRuns.isStopped(chat.id)) ||
      safeStorage.names(input.statement).length > 0
    ) {
      return
    }
    setApproval(toolCallId, 'checking')
    const signal = toolRuns.signal(chat.id)
    const run = Effect.suspend(() => {
      setApproval(toolCallId, 'run')
      return host.beforeRun(toolCallId).pipe(
        Effect.andThen(
          toolRuns
            .write({
              approved: true,
              byUser: false,
              chat,
              connectionResourceId,
              input,
              toolCallId,
              transcript,
            })
            .pipe(Effect.ignoreCause)
        ),
        Effect.ensuring(Effect.sync(() => forget(toolCallId)))
      )
    })
    const write = yield* Effect.exit(host.prepareWrite(input))
    // WARN(security): A statement that cannot be prepared is never run unjudged; `toolRuns.answer` fails it, and a passing failure is retried on the next render.
    if (Exit.isFailure(write)) {
      forget(toolCallId)
      return
    }
    const { additive, connection, kind } = write.value
    const providerId = yield* host.providerId(chat.id)
    const verdict = yield* Effect.andThen(ApiClient, (api) =>
      api.JudgeStatement({ chatId: chat.id, providerId, toolCallId })
    ).pipe(
      Effect.raceFirst(untilAborted(signal)),
      Effect.catchCause(() => Effect.succeed(null))
    )
    verdicts.set(toolCallId, verdict)
    let outcome = verdict ? 'skip' : 'none'
    if (verdict?.autoRun) {
      outcome = 'run'
    }
    host.capture('ai_chat_write_judged', {
      additive,
      destructive: kind === 'destructive',
      dialect: getDialect(connection.type),
      judge: verdict?.judge ?? null,
      outcome,
      probability: verdict?.judge === 'jev' ? verdict.probability : null,
    })
    // WARN(race): Judged unclaimed (`write` and `skip` claim): a statement the judge cannot rate, or rated after a switch to Ask, waits for any window's Run.
    if (signal.aborted || !verdict || host.approvalMode() !== 'auto') {
      forget(toolCallId)
      if (!signal.aborted) {
        host.awaitsRun?.()
      }
      return
    }
    if (verdict.autoRun) {
      return yield* run
    }
    forget(toolCallId)
    yield* Effect.forkDetach(
      toolRuns.skip({ chat, input, toolCallId, transcript }),
      {
        startImmediately: true,
      }
    )
  })

  return { autoApprovalsStore, autoApprove, getJudgedVerdict }
}
