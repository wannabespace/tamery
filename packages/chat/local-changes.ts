import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools, StatementVerdict } from '@tamery/ai/tools'
import { omit, whenAborted } from '@tamery/shared/utils'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { failureMessage, untilAborted } from './abort'
import type { ToolCallClaims } from './claims'
import { isTurnStopped } from './pending-calls'
import type { ChatToolRuns } from './tool-runs'

const DECLINED_EDIT = 'The user declined this change to a file.'

export const DECLINED_CHANGES = {
  delete_file: DECLINED_EDIT,
  edit_file: DECLINED_EDIT,
  run_command: 'The user declined to run this command.',
}

type LocalChangeName = keyof typeof DECLINED_CHANGES

export type LocalChange = {
  [Name in LocalChangeName]: {
    input: ChatTools[Name]['input']
    toolCallId: string
    toolName: Name
  }
}[LocalChangeName]

interface LocalChangeContext {
  chatId: string
  connectionResourceId: string
}

export interface LocalChangesHost<R> {
  judge: (
    change: LocalChange,
    context: LocalChangeContext
  ) => Effect.Effect<StatementVerdict | null, unknown, R>
  run: (
    change: LocalChange,
    context: LocalChangeContext
  ) => Effect.Effect<unknown, unknown, R>
  stop: (
    change: LocalChange,
    context: LocalChangeContext
  ) => Effect.Effect<unknown, unknown, R>
}

const getOutcome = (verdict: StatementVerdict | null) => {
  if (!verdict) {
    return 'none'
  }
  return verdict.autoRun ? 'run' : 'skip'
}

const getRunOutcome = (
  change: LocalChange,
  result: Exit.Exit<unknown, unknown>
) => {
  if (Exit.isFailure(result)) {
    return Cause.hasInterruptsOnly(result.cause) ? 'stopped' : 'failed'
  }
  if (change.toolName !== 'run_command') {
    return 'ok'
  }
  // WARN(cast): A command's run answers with its own tool's output.
  const { exitCode, stoppedBy } =
    result.value as ChatTools['run_command']['output']
  if (stoppedBy === 'timeout') {
    return 'timed_out'
  }
  if (stoppedBy === 'user') {
    return 'stopped'
  }
  return exitCode === 0 ? 'ok' : 'failed'
}

interface Decision {
  change: LocalChange
  chat: Chat<AppUIMessage>
  connectionResourceId: string
  transcript: AppUIMessage[]
}

// WARN(cast): Each change answers with its own tool's output; TypeScript cannot pair the union with `tool`.
const answer = (
  chat: Chat<AppUIMessage>,
  { toolCallId, toolName }: LocalChange,
  result: { errorText: string } | { output: unknown }
) => {
  void chat.addToolOutput({
    ...result,
    ...('errorText' in result && { state: 'output-error' }),
    tool: toolName,
    toolCallId,
  } as never)
}

export const createLocalChanges = <R>({
  approvalMode,
  capture,
  claims,
  files,
  toolRuns,
}: {
  approvalMode: () => 'ask' | 'auto'
  capture: (event: string, properties?: Record<string, unknown>) => void
  claims: ToolCallClaims
  files: LocalChangesHost<R> | null
  toolRuns: ChatToolRuns<R>
}) => {
  const localChangesStore = createStore<Record<string, 'checking' | 'run'>>({})
  const judged = new Set<string>()

  const mark = (toolCallId: string, state: 'checking' | 'run' | null) =>
    localChangesStore.set((changes) =>
      state ? { ...changes, [toolCallId]: state } : omit(changes, [toolCallId])
    )

  const decide = Effect.fn(function* decide({
    approved,
    auto = false,
    change,
    chat,
    connectionResourceId,
    transcript,
  }: Decision & { approved: boolean; auto?: boolean }) {
    if (
      !files ||
      !claims.decide(chat, change.toolCallId, transcript) ||
      !(yield* claims.claim(chat.id, change.toolCallId, change.toolName, !auto))
    ) {
      return
    }
    capture('ai_chat_file_edit_decided', {
      approved,
      auto,
      tool: change.toolName,
    })
    if (!approved) {
      answer(chat, change, { errorText: DECLINED_CHANGES[change.toolName] })
      return
    }
    mark(change.toolCallId, 'run')
    const context = { chatId: chat.id, connectionResourceId }
    // WARN(race): Stop ends the command in main and still waits for its answer, so what it printed reaches the chat.
    const result = yield* Effect.exit(
      Effect.andThen(
        Effect.forkScoped(
          Effect.andThen(
            whenAborted(toolRuns.signal(chat.id)),
            Effect.ignore(files.stop(change, context))
          )
        ),
        files.run(change, context)
      )
    ).pipe(
      Effect.scoped,
      Effect.ensuring(Effect.sync(() => mark(change.toolCallId, null)))
    )
    const outcome = getRunOutcome(change, result)
    capture('ai_chat_tool_run', {
      outcome,
      success: outcome === 'ok',
      tool: change.toolName,
    })
    answer(
      chat,
      change,
      Exit.isSuccess(result)
        ? { output: result.value }
        : { errorText: failureMessage(result.cause) }
    )
  })

  /** WARN(security): Auto runs a file change only on the server's judge, asked by desktop main; one it cannot rate waits for Run. */
  const autoApprove = Effect.fn(function* autoApprove(decision: Decision) {
    const { change, chat, connectionResourceId, transcript } = decision
    if (
      !files ||
      approvalMode() !== 'auto' ||
      judged.has(change.toolCallId) ||
      claims.isDecided(change.toolCallId) ||
      isTurnStopped(transcript, toolRuns.isStopped(chat.id))
    ) {
      return
    }
    judged.add(change.toolCallId)
    mark(change.toolCallId, 'checking')
    const signal = toolRuns.signal(chat.id)
    const verdict = yield* files
      .judge(change, { chatId: chat.id, connectionResourceId })
      .pipe(
        Effect.raceFirst(untilAborted(signal)),
        Effect.catchCause(() => Effect.succeed(null)),
        Effect.ensuring(Effect.sync(() => mark(change.toolCallId, null)))
      )
    capture('ai_chat_file_edit_judged', {
      judge: verdict?.judge ?? null,
      outcome: getOutcome(verdict),
      probability: verdict?.judge === 'jev' ? verdict.probability : null,
      tool: change.toolName,
    })
    // WARN(race): The mode is read again: a verdict landing after the user switched to Ask waits for Run.
    if (verdict?.autoRun && !signal.aborted && approvalMode() === 'auto') {
      yield* decide({ ...decision, approved: true, auto: true })
    } else if (verdict?.autoRun) {
      yield* Effect.ignore(
        files.stop(change, { chatId: chat.id, connectionResourceId })
      )
    }
  })

  return { autoApprove, decide, localChangesStore }
}
