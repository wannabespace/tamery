import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { RESUMABLE_TOOLS } from '@tamery/ai/tools'
import { getToolName, isToolUIPart } from 'ai'
import { createStore } from 'seitu'
import { v7 } from 'uuid'

import { orpc } from '~/lib/orpc'

import type { ChatToolPart } from './chat-tool-types'
import { getUnreachableReason } from './reachability'

interface ClaimedCall {
  input: unknown
  toolCallId: string
  toolName: string
}

export const NOT_RESUMED =
  'A step that does more than read, such as a subagent, a message to another chat or a note, runs only in the window that started it, never twice. If that window closed, ask the agent to carry on.'

const WINDOW_ID = v7()
/** WARN: Under the server's claim TTL for a resumable read (`RESUMABLE_CLAIM_SECONDS` in `@tamery/ai`), or a long read loses its claim to another window. */
const RENEW_MS = 20_000

/** WARN: Only these open the connection: a note, a share or a tab never waits until it is reachable. */
const DATABASE_TOOLS = new Set<string>([
  'column_values',
  'describe_table',
  'explain',
  'list_tables',
  'query',
  'search_schema',
] satisfies (keyof ChatTools)[])

const decided = new Set<string>()
const heldHere = new Set<string>()
export const decidedElsewhereStore = createStore<Record<string, true>>({})
export const heldToolCallsStore = createStore<Record<string, string>>({})

const requestClaim = (chatId: string, toolCallId: string, toolName: string) =>
  orpc.ai.claimToolCall.call(
    { chatId, toolCallId, toolName, windowId: WINDOW_ID },
    { context: { silent: true } }
  )

const hold = (toolCallId: string, reason: string) =>
  heldToolCallsStore.set((calls) => ({ ...calls, [toolCallId]: reason }))

const isUnreachable = async ({ input, toolCallId, toolName }: ClaimedCall) => {
  if (!DATABASE_TOOLS.has(toolName)) {
    return false
  }
  const reason = await getUnreachableReason(input)
  if (reason) {
    hold(toolCallId, reason)
  }
  return !!reason
}

// WARN: `addToolOutput` finds a call only among live turns and a reopened chat holds none, so seed the transcript first.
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

// WARN: A request that fails counts as won only for a call this window streamed; `resume` never runs on one.
const claim = async (chatId: string, toolCallId: string, toolName: string) => {
  const claimed = await requestClaim(chatId, toolCallId, toolName).catch(
    () => true
  )
  if (!claimed) {
    decided.add(toolCallId)
    decidedElsewhereStore.set((calls) => ({ ...calls, [toolCallId]: true }))
  }
  return claimed
}

// WARN: Marks the call decided before awaiting, so the pending-call scan never resumes a read this window is claiming; a call held here, or a read lost to another window, stays open for a later takeover.
const claimRead = async (chatId: string, call: ClaimedCall) => {
  decided.add(call.toolCallId)
  if (await isUnreachable(call)) {
    decided.delete(call.toolCallId)
    heldHere.add(call.toolCallId)
    return false
  }
  if (await claim(chatId, call.toolCallId, call.toolName)) {
    return true
  }
  if (RESUMABLE_TOOLS.has(call.toolName)) {
    decided.delete(call.toolCallId)
  }
  return false
}

// WARN: Takes over a read whose window closed before answering it, such as a desktop app quit mid-turn; the server's claim keeps a live window's read from running twice, and any other call is held, never run again.
const resume = async ({
  chat,
  part,
  transcript,
}: {
  chat: Chat<AppUIMessage>
  part: ChatToolPart
  transcript: AppUIMessage[]
}) => {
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
  return !(await isUnreachable(call)) &&
    (await requestClaim(chat.id, call.toolCallId, call.toolName).catch(
      () => false
    )) &&
    decide(chat, call.toolCallId, transcript)
    ? call
    : null
}

export const toolCallClaims = {
  claim,
  claimRead,
  decide,
  isDecided: (toolCallId: string) => decided.has(toolCallId),
  // WARN: A renewal another window won aborts the run and drops its failure, since that window answers the call now; `run` must drop a late answer too, as a tool may ignore the signal.
  keep: async <T>(
    chatId: string,
    { toolCallId, toolName }: ClaimedCall,
    run: (lease: AbortSignal) => Promise<T>
  ) => {
    decided.add(toolCallId)
    const lease = new AbortController()
    const timer = setInterval(() => {
      void requestClaim(chatId, toolCallId, toolName)
        .then((claimed) => claimed || lease.abort())
        .catch(() => null)
    }, RENEW_MS)
    try {
      return await run(lease.signal)
    } catch (error) {
      if (lease.signal.aborted) {
        return null
      }
      throw error
    } finally {
      clearInterval(timer)
    }
  },
  release: (toolCallIds: string[]) =>
    heldToolCallsStore.set((calls) =>
      Object.fromEntries(
        Object.entries(calls).filter(([id]) => !toolCallIds.includes(id))
      )
    ),
  resume,
  // WARN: A call this window streamed and held as unreachable runs through its own claim again; any other one goes through the takeover, which never reruns a call that is more than a read.
  retry: async ({
    chat,
    part,
    transcript,
  }: {
    chat: Chat<AppUIMessage>
    part: ChatToolPart
    transcript: AppUIMessage[]
  }) => {
    if (!heldHere.delete(part.toolCallId)) {
      return resume({ chat, part, transcript })
    }
    const call = {
      input: part.input,
      toolCallId: part.toolCallId,
      toolName: getToolName(part),
    }
    return (await claimRead(chat.id, call)) ? call : null
  },
}
