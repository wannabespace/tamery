import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { SKIPPED } from '@tamery/ai/tools'
import { toError } from '@tamery/shared/utils'
import type { ChatOnToolCallCallback } from 'ai'
import { getToolName, isToolUIPart } from 'ai'
import { Result } from 'better-result'
import { createStore } from 'seitu'

import { agentDatabase } from '~/core/agent/database'
import { getCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'

import { resumeSubagent } from '../subagents/subagents-store'
import type { ChatToolPart } from './chat-tool-types'
import { getUnreachableReason } from './reachability'
import { claimToolCall } from './tool-call-claim'

type AppChat = Chat<AppUIMessage>
type AnyToolCall = Parameters<
  ChatOnToolCallCallback<AppUIMessage>
>[0]['toolCall']
type ToolCall = Exclude<
  AnyToolCall,
  { dynamic: true } | { toolName: 'ask_user' | 'execute' }
>

export const DECLINED = 'The user declined to run this statement.'
export const READ_ONLY =
  "This chat only reads that connection: change data or schema only in the chat's own connection. Tell the user and suggest they open a chat in that connection to make the change; its card offers them one."

/** WARN: Under the server's claim TTL (`TOOL_CALL_CLAIM_SECONDS` in `@tamery/ai`), or a long run loses its claim to another window. */
const TOOL_CALL_RENEW_MS = 20_000

const runs = new Map<string, AbortController>()
const decided = new Set<string>()
export const decidedElsewhereStore = createStore<Record<string, true>>({})
export const heldToolCallsStore = createStore<
  Record<string, { connectionId: string; reason: string }>
>({})

const keepClaim = async <T>(
  chatId: string,
  toolCallId: string,
  run: () => Promise<T>
) => {
  const timer = setInterval(() => {
    void claimToolCall(chatId, toolCallId, 'read')
  }, TOOL_CALL_RENEW_MS)
  try {
    return await run()
  } finally {
    clearInterval(timer)
  }
}

const isHeld = async (toolCall: AnyToolCall) => {
  const held = await getUnreachableReason(toolCall.input)
  if (held) {
    heldToolCallsStore.set((calls) => ({
      ...calls,
      [toolCall.toolCallId]: held,
    }))
  }
  return !!held
}

const claimOnServer = async (
  chatId: string,
  toolCallId: string,
  kind: 'change' | 'read' = 'change'
) => {
  const claimed = await claimToolCall(chatId, toolCallId, kind)
  if (!claimed) {
    decided.add(toolCallId)
    decidedElsewhereStore.set((calls) => ({ ...calls, [toolCallId]: true }))
  }
  return claimed
}

// WARN: `addToolOutput` finds a call only among live turns and a reopened chat holds none, so seed the transcript first.
const claimDecision = (
  chat: AppChat,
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

const getSignal = (chatId: string) => {
  const running = runs.get(chatId)
  if (running && !running.signal.aborted) {
    return running.signal
  }
  const controller = new AbortController()
  runs.set(chatId, controller)
  return controller.signal
}

const isOwnConnection = (connectionId: string, connectionResourceId: string) =>
  getCollections().connectionsResourcesCollection.get(connectionResourceId)
    ?.connectionId === connectionId

const addReadOutput = async (
  chat: AppChat,
  { toolCallId, ...toolCall }: ToolCall,
  signal: AbortSignal,
  connectionResourceId: string
) => {
  switch (toolCall.toolName) {
    case 'column_values': {
      const output = await agentDatabase.columnValues(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'combine': {
      const { combineResults } = await import('../results/combine')
      const output = await combineResults(chat.messages, toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'create_share': {
      const { appActions } = await import('./app-actions')
      const output = appActions.createShare(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'export_result': {
      const { appActions } = await import('./app-actions')
      const output = appActions.exportResult(chat.messages, toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'message_chat': {
      const { messageChat } = await import('../chat-links/message-chat')
      const output = await messageChat({
        input: toolCall.input,
        sender: chat,
        signal,
      })
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_query': {
      const { appActions } = await import('./app-actions')
      const output = appActions.openQuery(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_table': {
      const { appActions } = await import('./app-actions')
      const output = appActions.openTable(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'describe_table': {
      const output = await agentDatabase.describeTable(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'explain': {
      const output = await agentDatabase.explain(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_connections': {
      const output = agentDatabase.connections('active-workspace')
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_tables': {
      const { schemas } = await agentDatabase.tables(toolCall.input)
      return chat.addToolOutput({
        output: { schemas },
        tool: toolCall.toolName,
        toolCallId,
      })
    }
    case 'read_chat': {
      const { pastChats } = await import('./past-chats')
      const output = await pastChats.read(toolCall.input.chatId)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_chats': {
      const { pastChats } = await import('./past-chats')
      const output = pastChats.search(toolCall.input, chat.id)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_saved_queries': {
      const output = agentDatabase.searchSavedQueries(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_schema': {
      const output = await agentDatabase.searchSchema(toolCall.input)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'propose_note': {
      const [{ resolveResource }, { schemaNotes }] = await Promise.all([
        import('~/core/agent/target'),
        import('~/core/schema-notes/notes'),
      ])
      const { column, note, schema, table } = toolCall.input
      const { resource } = resolveResource(toolCall.input)
      schemaNotes.add(
        { column, connectionResourceId: resource.id, note, schema, table },
        'agent'
      )
      return chat.addToolOutput({
        output: { note, saved: true },
        tool: toolCall.toolName,
        toolCallId,
      })
    }
    case 'spawn_agent': {
      const { spawnSubagent } = await import('../subagents/subagents')
      const output = await spawnSubagent({
        connectionResourceId,
        input: toolCall.input,
        parent: chat,
        signal,
        toolCallId,
      })
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'query': {
      const { run } = await agentDatabase.prepareRead(toolCall.input)
      const output = await run(signal)
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'web_search': {
      const { orpc } = await import('~/lib/orpc')
      const output = await orpc.ai.webSearch.call(
        { chatId: chat.id, query: toolCall.input.query },
        { context: { silent: true }, signal }
      )
      return chat.addToolOutput({ output, tool: toolCall.toolName, toolCallId })
    }
    default: {
      return toolCall satisfies never
    }
  }
}

const read = async (
  chat: AppChat,
  toolCall: ToolCall,
  connectionResourceId: string
) => {
  decided.add(toolCall.toolCallId)
  const result = await Result.tryPromise(() =>
    keepClaim(chat.id, toolCall.toolCallId, () =>
      addReadOutput(chat, toolCall, getSignal(chat.id), connectionResourceId)
    )
  )
  posthog.capture('ai_chat_tool_run', {
    success: result.isOk(),
    tool: toolCall.toolName,
  })
  if (result.isErr()) {
    void chat.addToolOutput({
      errorText: toError(result.error.cause).message,
      state: 'output-error',
      tool: toolCall.toolName,
      toolCallId: toolCall.toolCallId,
    })
  }
}

export const chatToolRuns = {
  // WARN: `execute` and `ask_user` always wait for the user; a change aimed at another connection is failed and claimed so no card runs it, even in Auto.
  answer: async (
    chat: AppChat,
    toolCall: AnyToolCall,
    connectionResourceId: string
  ) => {
    if (toolCall.dynamic || toolCall.toolName === 'ask_user') {
      return
    }
    if (toolCall.toolName === 'execute') {
      if (isOwnConnection(toolCall.input.connectionId, connectionResourceId)) {
        await isHeld(toolCall)
        return
      }
      decided.add(toolCall.toolCallId)
      if (await claimOnServer(chat.id, toolCall.toolCallId)) {
        void chat.addToolOutput({
          errorText: READ_ONLY,
          state: 'output-error',
          tool: toolCall.toolName,
          toolCallId: toolCall.toolCallId,
        })
      }
      return
    }
    if (
      !(await isHeld(toolCall)) &&
      (await claimOnServer(chat.id, toolCall.toolCallId, 'read'))
    ) {
      void read(chat, toolCall, connectionResourceId)
    }
  },
  claim: claimOnServer,
  reply: async ({
    chat,
    output,
    toolCallId,
    transcript,
  }: {
    chat: AppChat
    output: ChatTools['ask_user']['output']
    toolCallId: string
    transcript: AppUIMessage[]
  }) => {
    if (
      claimDecision(chat, toolCallId, transcript) &&
      (await claimOnServer(chat.id, toolCallId))
    ) {
      void chat.addToolOutput({ output, tool: 'ask_user', toolCallId })
    }
  },
  isDecided: (toolCallId: string) => decided.has(toolCallId),
  release: (toolCallIds: string[]) =>
    heldToolCallsStore.set((calls) =>
      Object.fromEntries(
        Object.entries(calls).filter(([id]) => !toolCallIds.includes(id))
      )
    ),
  // WARN: Answers a call whose window closed before answering it, such as a desktop app quit mid-turn; the server's claim keeps a live window's call from running twice.
  resume: async ({
    chat,
    connectionResourceId,
    part,
    transcript,
  }: {
    chat: AppChat
    connectionResourceId: string
    part: ChatToolPart
    transcript: AppUIMessage[]
  }) => {
    // WARN: A stored part carries the same name and input the call streamed with; TypeScript cannot pair a part's type with its input.
    const toolCall = {
      input: part.input,
      toolCallId: part.toolCallId,
      toolName: getToolName(part),
    } as ToolCall
    if (
      decided.has(toolCall.toolCallId) ||
      (await isHeld(toolCall)) ||
      !(await claimToolCall(chat.id, toolCall.toolCallId, 'read'))
    ) {
      return
    }
    if (!claimDecision(chat, toolCall.toolCallId, transcript)) {
      return
    }
    void read(chat, toolCall, connectionResourceId)
  },
  skip: async ({
    chat,
    toolCallId,
    transcript,
  }: {
    chat: AppChat
    toolCallId: string
    transcript: AppUIMessage[]
  }) => {
    if (
      !claimDecision(chat, toolCallId, transcript) ||
      !(await claimOnServer(chat.id, toolCallId))
    ) {
      return
    }
    resumeSubagent(chat.id)
    void chat.addToolOutput({
      errorText: SKIPPED,
      state: 'output-error',
      tool: 'execute',
      toolCallId,
    })
  },
  signal: getSignal,
  stop: (chatId: string) => runs.get(chatId)?.abort(),
  write: async ({
    approved,
    chat,
    connectionResourceId,
    input,
    toolCallId,
    transcript,
  }: {
    approved: boolean
    chat: AppChat
    connectionResourceId: string
    input: ChatTools['execute']['input']
    toolCallId: string
    transcript: AppUIMessage[]
  }) => {
    if (
      !claimDecision(chat, toolCallId, transcript) ||
      !(await claimOnServer(chat.id, toolCallId))
    ) {
      return
    }
    resumeSubagent(chat.id)
    if (
      !approved ||
      !isOwnConnection(input.connectionId, connectionResourceId)
    ) {
      void chat.addToolOutput({
        errorText: approved ? READ_ONLY : DECLINED,
        state: 'output-error',
        tool: 'execute',
        toolCallId,
      })
      return
    }
    const result = await Result.tryPromise(async () => {
      const { run } = await agentDatabase.prepareWrite(input)
      return run(getSignal(chat.id))
    })
    if (result.isErr()) {
      const error = toError(result.error.cause)
      void chat.addToolOutput({
        errorText: error.message,
        state: 'output-error',
        tool: 'execute',
        toolCallId,
      })
      throw error
    }
    void chat.addToolOutput({
      output: result.value,
      tool: 'execute',
      toolCallId,
    })
  },
}
