import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { SKIPPED } from '@tamery/ai/tools'
import { omit, toError } from '@tamery/shared/utils'
import type { ChatOnToolCallCallback } from 'ai'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { agentDatabase } from '~/core/agent/database'
import { getCollections } from '~/core/collections'
import { untilAborted } from '~/lib/abort'
import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'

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
export const stoppedChatsStore = createStore<Record<string, true>>({})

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

const addReadOutput = Effect.fn(function* addReadOutput(
  chat: AppChat,
  { toolCallId, ...toolCall }: ToolCall,
  signal: AbortSignal,
  connectionResourceId: string
) {
  const answer = (output: Parameters<AppChat['addToolOutput']>[0]) =>
    Effect.promise(() => Promise.resolve(chat.addToolOutput(output)))
  switch (toolCall.toolName) {
    case 'column_values': {
      const output = yield* agentDatabase.columnValues(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'combine': {
      const { combineResults } = yield* Effect.promise(
        () => import('../results/combine')
      )
      const output = yield* Effect.promise(() =>
        combineResults(chat.messages, toolCall.input)
      )
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'create_share': {
      const { appActions } = yield* Effect.promise(
        () => import('./app-actions')
      )
      const output = appActions.createShare(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'export_result': {
      const { appActions } = yield* Effect.promise(
        () => import('./app-actions')
      )
      const output = appActions.exportResult(chat.messages, toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'message_chat': {
      const { messageChat } = yield* Effect.promise(
        () => import('../chat-links/message-chat')
      )
      const output = yield* messageChat({
        input: toolCall.input,
        sender: chat,
        signal,
      })
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_query': {
      const { appActions } = yield* Effect.promise(
        () => import('./app-actions')
      )
      const output = appActions.openQuery(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'open_table': {
      const { appActions } = yield* Effect.promise(
        () => import('./app-actions')
      )
      const output = appActions.openTable(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'describe_table': {
      const output = yield* agentDatabase.describeTable(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'explain': {
      const output = yield* agentDatabase.explain(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_connections': {
      const output = agentDatabase.connections('active-workspace')
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'list_tables': {
      const { schemas } = yield* agentDatabase.tables(toolCall.input)
      return yield* answer({
        output: { schemas },
        tool: toolCall.toolName,
        toolCallId,
      })
    }
    case 'read_chat': {
      const { pastChats } = yield* Effect.promise(() => import('./past-chats'))
      const output = yield* pastChats.read(toolCall.input.chatId)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_chats': {
      const { pastChats } = yield* Effect.promise(() => import('./past-chats'))
      const output = pastChats.search(toolCall.input, chat.id)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_saved_queries': {
      const output = agentDatabase.searchSavedQueries(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'search_schema': {
      const output = yield* agentDatabase.searchSchema(toolCall.input)
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'propose_note': {
      const [{ resolveResource }, { schemaNotes }] = yield* Effect.promise(() =>
        Promise.all([
          import('~/core/agent/target'),
          import('~/core/schema-notes/notes'),
        ])
      )
      const { column, note, schema, table } = toolCall.input
      const { resource } = resolveResource(toolCall.input)
      schemaNotes.add(
        { column, connectionResourceId: resource.id, note, schema, table },
        'agent'
      )
      return yield* answer({
        output: { note, saved: true },
        tool: toolCall.toolName,
        toolCallId,
      })
    }
    case 'spawn_agent': {
      const { spawnSubagent } = yield* Effect.promise(
        () => import('../subagents/subagents')
      )
      const output = yield* spawnSubagent({
        connectionResourceId,
        input: toolCall.input,
        parent: chat,
        signal,
        toolCallId,
      })
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'query': {
      const output = yield* Effect.raceFirst(
        Effect.andThen(
          agentDatabase.prepareRead(toolCall.input),
          ({ run }) => run
        ),
        untilAborted(signal)
      )
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    case 'web_search': {
      const output = yield* api.ai.webSearch(
        { chatId: chat.id, query: toolCall.input.query },
        { context: { silent: true }, signal }
      )
      return yield* answer({ output, tool: toolCall.toolName, toolCallId })
    }
    default: {
      return toolCall satisfies never
    }
  }
})

const read = Effect.fn(function* read(
  chat: AppChat,
  toolCall: ToolCall,
  connectionResourceId: string
) {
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
  const result = yield* Effect.exit(
    toolCallClaims.keep(
      chat.id,
      toolCall,
      addReadOutput(chat, toolCall, getSignal(chat.id), connectionResourceId)
    )
  )
  posthog.capture('ai_chat_tool_run', {
    success: Exit.isSuccess(result),
    tool: toolCall.toolName,
  })
  if (Exit.isFailure(result)) {
    void chat.addToolOutput({
      errorText: toError(Cause.squash(result.cause)).message,
      state: 'output-error',
      tool: toolCall.toolName,
      toolCallId: toolCall.toolCallId,
    })
  }
})

export const chatToolRuns = {
  // WARN(contract): `execute` and `ask_user` always wait for the user; a change aimed at another connection or whose statement is invalid is failed and claimed, even in Auto.
  answer: Effect.fn(function* answer(
    chat: AppChat,
    toolCall: AnyToolCall,
    connectionResourceId: string
  ) {
    if (toolCall.dynamic || toolCall.toolName === 'ask_user') {
      return
    }
    if (toolCall.toolName === 'execute') {
      const errorText = isOwnConnection(
        toolCall.input.connectionId,
        connectionResourceId
      )
        ? yield* agentDatabase.checkWrite(toolCall.input).pipe(
            Effect.as(null),
            Effect.catchCause((cause) =>
              Effect.succeed(toError(Cause.squash(cause)).message)
            )
          )
        : READ_ONLY
      if (
        !errorText ||
        !toolCallClaims.decide(chat, toolCall.toolCallId, chat.messages)
      ) {
        return
      }
      if (
        yield* toolCallClaims.claim(chat.id, toolCall.toolCallId, 'execute')
      ) {
        resumeSubagent(chat.id)
        void chat.addToolOutput({
          errorText,
          state: 'output-error',
          tool: toolCall.toolName,
          toolCallId: toolCall.toolCallId,
        })
      }
      return
    }
    if (yield* toolCallClaims.claimRead(chat.id, toolCall)) {
      yield* Effect.forkDetach(read(chat, toolCall, connectionResourceId), {
        startImmediately: true,
      })
    }
  }),
  reply: Effect.fn(function* reply({
    chat,
    output,
    toolCallId,
    transcript,
  }: {
    chat: AppChat
    output: ChatTools['ask_user']['output']
    toolCallId: string
    transcript: AppUIMessage[]
  }) {
    if (
      toolCallClaims.decide(chat, toolCallId, transcript) &&
      (yield* toolCallClaims.claim(chat.id, toolCallId, 'ask_user'))
    ) {
      void chat.addToolOutput({ output, tool: 'ask_user', toolCallId })
    }
  }),
  resume: Effect.fn(function* resume({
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
  }) {
    const call = yield* (retry ? toolCallClaims.retry : toolCallClaims.resume)({
      chat,
      part,
      transcript,
    })
    if (call) {
      resumeSubagent(chat.id)
      // WARN(cast): A stored part carries the same name and input the call streamed with; TypeScript cannot pair a part's type with its input.
      yield* Effect.forkDetach(
        read(chat, call as ToolCall, connectionResourceId),
        {
          startImmediately: true,
        }
      )
    }
  }),
  skip: Effect.fn(function* skip({
    chat,
    toolCallId,
    transcript,
  }: {
    chat: AppChat
    toolCallId: string
    transcript: AppUIMessage[]
  }) {
    if (
      !toolCallClaims.decide(chat, toolCallId, transcript) ||
      !(yield* toolCallClaims.claim(chat.id, toolCallId, 'execute'))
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
  }),
  isStopped: (chatId: string) => !!stoppedChatsStore.get()[chatId],
  proceed: (chatId: string) => {
    if (stoppedChatsStore.get()[chatId]) {
      stoppedChatsStore.set((chats) => omit(chats, [chatId]))
    }
  },
  signal: getSignal,
  stop: (chatId: string) => {
    stoppedChatsStore.set((chats) => ({ ...chats, [chatId]: true }))
    runs.get(chatId)?.abort()
  },
  write: Effect.fn(function* write({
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
  }) {
    if (
      !toolCallClaims.decide(chat, toolCallId, transcript) ||
      !(yield* toolCallClaims.claim(chat.id, toolCallId, 'execute'))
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
    const result = yield* Effect.exit(
      Effect.raceFirst(
        Effect.andThen(agentDatabase.prepareWrite(input), ({ run }) => run),
        untilAborted(getSignal(chat.id))
      )
    )
    if (Exit.isFailure(result)) {
      const error = toError(Cause.squash(result.cause))
      void chat.addToolOutput({
        errorText: error.message,
        state: 'output-error',
        tool: 'execute',
        toolCallId,
      })
      return yield* Effect.fail(error)
    }
    void chat.addToolOutput({
      output: result.value,
      tool: 'execute',
      toolCallId,
    })
  }),
}
