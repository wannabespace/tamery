import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { SKIPPED } from '@tamery/ai/tools'
import { toError } from '@tamery/shared/utils'
import type { ChatOnToolCallCallback } from 'ai'
import { Cause, Effect, Exit, Result } from 'effect'

import { agentDatabase } from '~/core/agent/database'
import { getCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'
import { runtime } from '~/lib/runtime'

import { resumeSubagent } from '../subagents/subagents-store'
import type { ChatToolPart } from './chat-tool-types'
import { toolCallClaims } from './tool-call-claim'

type AppChat = Chat<AppUIMessage>
type AnyToolCall = Parameters<
  ChatOnToolCallCallback<AppUIMessage>
>[0]['toolCall']
type ToolCall = Exclude<
  AnyToolCall,
  { dynamic: true } | { toolName: 'ask_user' | 'execute' }
>

export const DECLINED = 'The user declined to run this statement.'
export const RELAYED_OWN_ONLY =
  "A message from another chat may only read this chat's own connection. Answer with what you can read here; the user can ask in a chat of that connection."
export const READ_ONLY =
  "This chat only reads that connection: change data or schema only in the chat's own connection. Tell the user and suggest they open a chat in that connection to make the change; its card offers them one."

const runs = new Map<string, AbortController>()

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
  connectionResourceId: string,
  answer: AppChat['addToolOutput']
) => {
  switch (toolCall.toolName) {
    case 'column_values': {
      const output = await runtime.runPromise(
        agentDatabase.columnValues(toolCall.input)
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'combine': {
      const { combineResults } = await import('../results/combine')
      const output = await combineResults(chat.messages, toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'create_share': {
      const { appActions } = await import('./app-actions')
      const output = appActions.createShare(toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'export_result': {
      const { appActions } = await import('./app-actions')
      const output = appActions.exportResult(chat.messages, toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'message_chat': {
      const { messageChat } = await import('../chat-links/message-chat')
      const output = await messageChat({
        input: toolCall.input,
        sender: chat,
        signal,
      })
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_query': {
      const { appActions } = await import('./app-actions')
      const output = appActions.openQuery(toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_table': {
      const { appActions } = await import('./app-actions')
      const output = appActions.openTable(toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'describe_table': {
      const output = await runtime.runPromise(
        agentDatabase.describeTable(toolCall.input)
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'explain': {
      const output = await runtime.runPromise(
        agentDatabase.explain(toolCall.input)
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_connections': {
      const output = agentDatabase.connections('active-workspace')
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_tables': {
      const { schemas } = await runtime.runPromise(
        agentDatabase.tables(toolCall.input)
      )
      return answer({
        output: { schemas },
        tool: toolCall.toolName,
        toolCallId,
      })
    }
    case 'read_chat': {
      const { pastChats } = await import('./past-chats')
      const output = await pastChats.read(toolCall.input.chatId)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_chats': {
      const { pastChats } = await import('./past-chats')
      const output = pastChats.search(toolCall.input, chat.id)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_saved_queries': {
      const output = agentDatabase.searchSavedQueries(toolCall.input)
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_schema': {
      const output = await runtime.runPromise(
        agentDatabase.searchSchema(toolCall.input)
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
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
      return answer({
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
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'query': {
      const output = await runtime.runPromise(
        Effect.andThen(
          agentDatabase.prepareRead(toolCall.input),
          ({ run }) => run
        ),
        { signal }
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'web_search': {
      const { orpc } = await import('~/lib/orpc')
      const output = await orpc.ai.webSearch.call(
        { chatId: chat.id, query: toolCall.input.query },
        { context: { silent: true }, signal }
      )
      return answer({ output, tool: toolCall.toolName, toolCallId })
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
  const asked = chat.messages.findLast(({ role }) => role === 'user')
  if (
    asked &&
    isRelayed(asked) &&
    'connectionId' in toolCall.input &&
    !isOwnConnection(toolCall.input.connectionId, connectionResourceId)
  ) {
    void chat.addToolOutput({
      errorText: RELAYED_OWN_ONLY,
      state: 'output-error',
      tool: toolCall.toolName,
      toolCallId: toolCall.toolCallId,
    })
    return
  }
  const result = await Effect.runPromise(
    Effect.tryPromise(() =>
      toolCallClaims.keep(chat.id, toolCall, (lease) =>
        addReadOutput(
          chat,
          toolCall,
          AbortSignal.any([getSignal(chat.id), lease]),
          connectionResourceId,
          (output) =>
            lease.aborted ? Promise.resolve() : chat.addToolOutput(output)
        )
      )
    ).pipe(Effect.result)
  )
  posthog.capture('ai_chat_tool_run', {
    success: Result.isSuccess(result),
    tool: toolCall.toolName,
  })
  if (Result.isFailure(result)) {
    void chat.addToolOutput({
      errorText: toError(result.failure.cause).message,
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
      if (
        isOwnConnection(toolCall.input.connectionId, connectionResourceId) ||
        !toolCallClaims.decide(chat, toolCall.toolCallId, chat.messages)
      ) {
        return
      }
      if (await toolCallClaims.claim(chat.id, toolCall.toolCallId, 'execute')) {
        void chat.addToolOutput({
          errorText: READ_ONLY,
          state: 'output-error',
          tool: toolCall.toolName,
          toolCallId: toolCall.toolCallId,
        })
      }
      return
    }
    if (await toolCallClaims.claimRead(chat.id, toolCall)) {
      void read(chat, toolCall, connectionResourceId)
    }
  },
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
      toolCallClaims.decide(chat, toolCallId, transcript) &&
      (await toolCallClaims.claim(chat.id, toolCallId, 'ask_user'))
    ) {
      void chat.addToolOutput({ output, tool: 'ask_user', toolCallId })
    }
  },
  resume: async ({
    chat,
    connectionResourceId,
    part,
    retry = false,
    transcript,
  }: {
    chat: AppChat
    connectionResourceId: string
    part: ChatToolPart
    retry?: boolean
    transcript: AppUIMessage[]
  }) => {
    const call = await (retry ? toolCallClaims.retry : toolCallClaims.resume)({
      chat,
      part,
      transcript,
    })
    if (call) {
      // WARN: A stored part carries the same name and input the call streamed with; TypeScript cannot pair a part's type with its input.
      void read(chat, call as ToolCall, connectionResourceId)
    }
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
      !toolCallClaims.decide(chat, toolCallId, transcript) ||
      !(await toolCallClaims.claim(chat.id, toolCallId, 'execute'))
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
      !toolCallClaims.decide(chat, toolCallId, transcript) ||
      !(await toolCallClaims.claim(chat.id, toolCallId, 'execute'))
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
    const result = await runtime.runPromiseExit(
      Effect.andThen(agentDatabase.prepareWrite(input), ({ run }) => run),
      { signal: getSignal(chat.id) }
    )
    if (Exit.isFailure(result)) {
      const error = toError(Cause.squash(result.cause))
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
