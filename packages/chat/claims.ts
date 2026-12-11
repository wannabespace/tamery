import type { Chat } from '@ai-sdk/react'
import { isLocalChange, isFolderTool } from '@tamery/ai/folder-tools'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { RESUMABLE_TOOLS } from '@tamery/ai/tools'
import { ApiClient } from '@tamery/api-contract/client'
import { getToolName, isToolUIPart } from 'ai'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { createStore } from 'seitu'

import type { ChatToolPart } from './tool-part'

interface ClaimedCall {
  input: unknown
  toolCallId: string
  toolName: string
}

export type UnreachableReason = (
  call: Pick<ClaimedCall, 'input' | 'toolName'> & {
    connectionResourceId: string
  }
) => Effect.Effect<string | null>

export const NOT_RESUMED =
  'A step that does more than read, such as a subagent, a message to another chat or a note, runs only in the window that started it, never twice. If that window closed, click Continue.'

export const FOLDER_ELSEWHERE =
  'This step reads a folder on your computer. Open the chat in the desktop app where you picked the folder.'

const WINDOW_ID = SecureRandom.uuidV7Unsafe()
/** WARN(sync): Under the server's claim TTL for a resumable read (`RESUMABLE_CLAIM_SECONDS` in `@tamery/ai`), or a long read loses its claim to another window. */
const RENEW_MS = 20_000

const DATABASE_TOOLS = new Set<string>([
  'column_values',
  'describe_table',
  'explain',
  'list_tables',
  'query',
  'search_schema',
] satisfies (keyof ChatTools)[])

const requestClaim = (
  chatId: string,
  toolCallId: string,
  toolName: string,
  byUser = false
) =>
  Effect.andThen(ApiClient, (api) =>
    api.ClaimToolCall({
      byUser,
      chatId,
      commands: toolName === 'run_command',
      files: isFolderTool(toolName),
      toolCallId,
      toolName,
      windowId: WINDOW_ID,
    })
  )

export type ToolCallClaims = ReturnType<
  typeof createToolCallClaims
>['toolCallClaims']

export const createToolCallClaims = ({
  unreachableReason,
}: {
  unreachableReason: UnreachableReason
}) => {
  const decided = new Set<string>()
  const heldHere = new Set<string>()
  const decidedElsewhereStore = createStore<Record<string, true>>({})
  const heldToolCallsStore = createStore<Record<string, string>>({})

  const onHeldCall = (
    chat: Chat<AppUIMessage>,
    listener: (message: AppUIMessage) => void
  ) =>
    heldToolCallsStore.subscribe((held) => {
      const message = chat.lastMessage
      if (
        message?.parts.some(
          (part) => isToolUIPart(part) && !!held[part.toolCallId]
        )
      ) {
        listener(message)
      }
    })

  const hold = (toolCallId: string, reason: string) =>
    heldToolCallsStore.set((calls) => ({ ...calls, [toolCallId]: reason }))

  const isUnreachable = Effect.fn(function* isUnreachable(
    connectionResourceId: string,
    { input, toolCallId, toolName }: ClaimedCall
  ) {
    if (!DATABASE_TOOLS.has(toolName) && !isFolderTool(toolName)) {
      return false
    }
    const reason = yield* unreachableReason({
      connectionResourceId,
      input,
      toolName,
    })
    if (reason) {
      hold(toolCallId, reason)
    }
    return !!reason
  })

  // WARN(engine): `addToolOutput` finds a call only among live turns and a reopened chat holds none, so seed the transcript first.
  const decide = (
    chat: Chat<AppUIMessage>,
    toolCallId: string,
    transcript: AppUIMessage[]
  ) => {
    if (decided.has(toolCallId)) {
      return false
    }
    decided.add(toolCallId)
    const isLive = chat.messages.some(({ parts }) =>
      parts.some((part) => isToolUIPart(part) && part.toolCallId === toolCallId)
    )
    if (!isLive) {
      chat.messages = transcript
    }
    return true
  }

  // WARN(contract): A failed request counts as won only for a call this window streamed (`resume` never runs on one), never a file change: two windows would write.
  const claim = Effect.fn(function* claim(
    chatId: string,
    toolCallId: string,
    toolName: string,
    byUser = false
  ) {
    const claimed = yield* requestClaim(
      chatId,
      toolCallId,
      toolName,
      byUser
    ).pipe(Effect.catchCause(() => Effect.succeed(null)))
    if (claimed === null && isLocalChange(toolName)) {
      decided.delete(toolCallId)
      return false
    }
    if (claimed === false) {
      decided.add(toolCallId)
      decidedElsewhereStore.set((calls) => ({ ...calls, [toolCallId]: true }))
    }
    return claimed !== false
  })

  // WARN(race): Marks the call decided before awaiting, so the pending-call scan never resumes a read being claimed; a held or lost call stays open for a later takeover.
  const claimRead = Effect.fn(function* claimRead(
    chatId: string,
    connectionResourceId: string,
    call: ClaimedCall
  ) {
    decided.add(call.toolCallId)
    if (yield* isUnreachable(connectionResourceId, call)) {
      decided.delete(call.toolCallId)
      heldHere.add(call.toolCallId)
      return false
    }
    if (yield* claim(chatId, call.toolCallId, call.toolName)) {
      return true
    }
    if (RESUMABLE_TOOLS.has(call.toolName)) {
      decided.delete(call.toolCallId)
    }
    return false
  })

  // WARN(race): Takes over a read whose window closed before answering it; the server's claim keeps a live window's read from running twice, and other calls are held.
  const resume = Effect.fn(function* resume({
    chat,
    connectionResourceId,
    part,
    transcript,
  }: {
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    part: ChatToolPart
    transcript: AppUIMessage[]
  }) {
    const call = {
      input: part.input,
      toolCallId: part.toolCallId,
      toolName: getToolName(part),
    }
    if (decided.has(call.toolCallId)) {
      return null
    }
    if (!RESUMABLE_TOOLS.has(call.toolName)) {
      hold(call.toolCallId, NOT_RESUMED)
      return null
    }
    if (yield* isUnreachable(connectionResourceId, call)) {
      return null
    }
    const claimed = yield* requestClaim(
      chat.id,
      call.toolCallId,
      call.toolName
    ).pipe(Effect.catchCause(() => Effect.succeed(false)))
    return claimed && decide(chat, call.toolCallId, transcript) ? call : null
  })

  const toolCallClaims = {
    claim,
    claimRead,
    decide,
    isDecided: (toolCallId: string) => decided.has(toolCallId),
    // WARN(race): A renewal another window won interrupts the run, dropping its failure and any late answer, since that window answers the call now.
    keep: Effect.fn(function* keep<A, E, R>(
      chatId: string,
      { toolCallId, toolName }: ClaimedCall,
      run: Effect.Effect<A, E, R>
    ) {
      return yield* Effect.raceFirst(
        run,
        requestClaim(chatId, toolCallId, toolName).pipe(
          Effect.catchCause(() => Effect.succeed(true)),
          Effect.delay(RENEW_MS),
          Effect.repeat({ until: (claimed) => !claimed }),
          Effect.as(null)
        )
      )
    }),
    release: (toolCallIds: string[]) =>
      heldToolCallsStore.set((calls) =>
        Object.fromEntries(
          Object.entries(calls).filter(([id]) => !toolCallIds.includes(id))
        )
      ),
    resume,
    // WARN(race): A call this window streamed and held as unreachable runs through its own claim again; others go through the takeover, which never reruns more than a read.
    retry: Effect.fn(function* retry({
      chat,
      connectionResourceId,
      part,
      transcript,
    }: {
      chat: Chat<AppUIMessage>
      connectionResourceId: string
      part: ChatToolPart
      transcript: AppUIMessage[]
    }) {
      if (!heldHere.delete(part.toolCallId)) {
        return yield* resume({ chat, connectionResourceId, part, transcript })
      }
      const call = {
        input: part.input,
        toolCallId: part.toolCallId,
        toolName: getToolName(part),
      }
      return (yield* claimRead(chat.id, connectionResourceId, call))
        ? call
        : null
    }),
  }

  return {
    decidedElsewhereStore,
    heldToolCallsStore,
    onHeldCall,
    toolCallClaims,
  }
}
