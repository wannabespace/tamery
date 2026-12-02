import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { SKIPPED } from '@tamery/ai/tools'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { omit, toError } from '@tamery/shared/utils'
import type { ChatOnToolCallCallback } from 'ai'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { agentDatabase } from '~/core/agent/database'
import { getCollections } from '~/core/collections'
import { failureMessage, untilAborted } from '~/lib/abort'
import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'
import {
  recordRefusal,
  withActivityLog,
} from '~/modules/agent-activity/with-activity-log'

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

type ToolOutput = Parameters<AppChat['addToolOutput']>[0]

const fail = (
  chat: AppChat,
  tool: ToolOutput['tool'],
  toolCallId: string,
  errorText: string
) => {
  void chat.addToolOutput({
    errorText,
    state: 'output-error',
    tool,
    toolCallId,
  })
}

const loadAppActions = Effect.promise(() => import('./app-actions'))
const loadPastChats = Effect.promise(() => import('./past-chats'))

const getReadOutput = Effect.fn(function* getReadOutput(
  chat: AppChat,
  toolCall: ToolCall,
  signal: AbortSignal,
  connectionResourceId: string
) {
  switch (toolCall.toolName) {
    case 'column_values': {
      return yield* agentDatabase.columnValues(toolCall.input)
    }
    case 'combine': {
      const { combineResults } = yield* Effect.promise(
        () => import('../results/combine')
      )
      return yield* combineResults(chat.messages, toolCall.input)
    }
    case 'create_share': {
      const { appActions } = yield* loadAppActions
      return appActions.createShare(toolCall.input)
    }
    case 'export_result': {
      const { appActions } = yield* loadAppActions
      return appActions.exportResult(chat.messages, toolCall.input)
    }
    case 'message_chat': {
      const { messageChat } = yield* Effect.promise(
        () => import('../chat-links/message-chat')
      )
      return yield* messageChat({ input: toolCall.input, sender: chat, signal })
    }
    case 'open_query': {
      const { appActions } = yield* loadAppActions
      return appActions.openQuery(toolCall.input)
    }
    case 'open_table': {
      const { appActions } = yield* loadAppActions
      return appActions.openTable(toolCall.input)
    }
    case 'describe_table': {
      return yield* agentDatabase.describeTable(toolCall.input)
    }
    case 'explain': {
      return yield* agentDatabase.explain(toolCall.input)
    }
    case 'list_connections': {
      return agentDatabase.connections('active-workspace')
    }
    case 'list_tables': {
      const { schemas } = yield* agentDatabase.tables(toolCall.input)
      return { schemas }
    }
    case 'read_chat': {
      const { pastChats } = yield* loadPastChats
      return yield* pastChats.read(toolCall.input.chatId)
    }
    case 'search_chats': {
      const { pastChats } = yield* loadPastChats
      return pastChats.search(toolCall.input, chat.id)
    }
    case 'search_saved_queries': {
      return agentDatabase.searchSavedQueries(toolCall.input)
    }
    case 'search_schema': {
      return yield* agentDatabase.searchSchema(toolCall.input)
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
      return { note, saved: true }
    }
    case 'spawn_agent': {
      const { spawnSubagent } = yield* Effect.promise(
        () => import('../subagents/subagents')
      )
      return yield* spawnSubagent({
        connectionResourceId,
        input: toolCall.input,
        parent: chat,
        signal,
        toolCallId: toolCall.toolCallId,
      })
    }
    case 'query': {
      return yield* Effect.raceFirst(
        Effect.andThen(
          agentDatabase.prepareRead(toolCall.input),
          ({ run }) => run
        ),
        untilAborted(signal)
      )
    }
    case 'web_search': {
      return yield* api.ai
        .webSearch({ chatId: chat.id, query: toolCall.input.query })
        .pipe(
          Effect.provideService(SilentFailures, true),
          Effect.raceFirst(untilAborted(signal))
        )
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
    yield* recordRefusal(toolCall.toolName, toolCall.input, RELAYED_OWN_ONLY)
    fail(chat, toolCall.toolName, toolCall.toolCallId, RELAYED_OWN_ONLY)
    return
  }
  const result = yield* Effect.exit(
    toolCallClaims.keep(
      chat.id,
      toolCall,
      withActivityLog(
        toolCall.toolName,
        toolCall.input,
        getReadOutput(chat, toolCall, getSignal(chat.id), connectionResourceId)
      ).pipe(
        Effect.andThen((output) =>
          Effect.promise(() =>
            Promise.resolve(
              chat.addToolOutput(
                // WARN(cast): Each case returns its own tool's output; TypeScript cannot pair the switch's union with `toolName`.
                {
                  output,
                  tool: toolCall.toolName,
                  toolCallId: toolCall.toolCallId,
                } as ToolOutput
              )
            )
          )
        )
      )
    )
  )
  posthog.capture('ai_chat_tool_run', {
    success: Exit.isSuccess(result),
    tool: toolCall.toolName,
  })
  if (Exit.isFailure(result)) {
    fail(
      chat,
      toolCall.toolName,
      toolCall.toolCallId,
      failureMessage(result.cause)
    )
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
        yield* recordRefusal('execute', toolCall.input, errorText)
        fail(chat, toolCall.toolName, toolCall.toolCallId, errorText)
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
      (yield* toolCallClaims.claim(chat.id, toolCallId, 'ask_user', true))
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
    input,
    toolCallId,
    transcript,
  }: {
    chat: AppChat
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
    yield* recordRefusal('execute', input, SKIPPED)
    fail(chat, 'execute', toolCallId, SKIPPED)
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
    byUser,
    chat,
    connectionResourceId,
    input,
    toolCallId,
    transcript,
  }: {
    approved: boolean
    byUser: boolean
    chat: AppChat
    connectionResourceId: string
    input: ChatTools['execute']['input']
    toolCallId: string
    transcript: AppUIMessage[]
  }) {
    if (
      !toolCallClaims.decide(chat, toolCallId, transcript) ||
      !(yield* toolCallClaims.claim(chat.id, toolCallId, 'execute', byUser))
    ) {
      return
    }
    resumeSubagent(chat.id)
    if (
      !approved ||
      !isOwnConnection(input.connectionId, connectionResourceId)
    ) {
      const errorText = approved ? READ_ONLY : DECLINED
      yield* recordRefusal('execute', input, errorText)
      fail(chat, 'execute', toolCallId, errorText)
      return
    }
    const result = yield* Effect.exit(
      withActivityLog(
        'execute',
        input,
        Effect.raceFirst(
          Effect.andThen(agentDatabase.prepareWrite(input), ({ run }) => run),
          untilAborted(getSignal(chat.id))
        )
      )
    )
    if (Exit.isFailure(result)) {
      const error = new Error(failureMessage(result.cause))
      fail(chat, 'execute', toolCallId, error.message)
      return yield* Effect.fail(error)
    }
    void chat.addToolOutput({
      output: result.value,
      tool: 'execute',
      toolCallId,
    })
  }),
}
