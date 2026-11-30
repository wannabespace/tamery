import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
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

const decided = new Set<string>()
export const decidedElsewhereStore = createStore<Record<string, true>>({})
export const heldToolCallsStore = createStore<Record<string, string>>({})

const requestClaim = (chatId: string, toolCallId: string, toolName: string) =>
  orpc.ai.claimToolCall.call(
    { chatId, toolCallId, toolName, windowId: WINDOW_ID },
    { context: { silent: true } }
  )

const hold = (toolCallId: string, reason: string) =>
  heldToolCallsStore.set((calls) => ({ ...calls, [toolCallId]: reason }))

const isUnreachable = async ({ input, toolCallId }: ClaimedCall) => {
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

export const toolCallClaims = {
  claim,
  claimRead: async (chatId: string, call: ClaimedCall) =>
    !(await isUnreachable(call)) &&
    claim(chatId, call.toolCallId, call.toolName),
  decide,
  isDecided: (toolCallId: string) => decided.has(toolCallId),
  keep: async <T>(
    chatId: string,
    { toolCallId, toolName }: ClaimedCall,
    run: () => Promise<T>
  ) => {
    decided.add(toolCallId)
    const timer = setInterval(() => {
      void requestClaim(chatId, toolCallId, toolName).catch(() => null)
    }, RENEW_MS)
    try {
      return await run()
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
  // WARN: Takes over a read whose window closed before answering it, such as a desktop app quit mid-turn; the server's claim keeps a live window's read from running twice, and any other call is held, never run again.
  resume: async ({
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
  },
}
