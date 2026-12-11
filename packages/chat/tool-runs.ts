import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { SKIPPED } from '@tamery/ai/tools'
import { ApiClient } from '@tamery/api-contract/client'
import { omit, toError } from '@tamery/shared/utils'
import type { ChatOnToolCallCallback } from 'ai'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { failureMessage, untilAborted } from './abort'
import type { ToolCallClaims } from './claims'
import { DECLINED, ToolCallRefused } from './errors'
import type { ChatToolPart } from './tool-part'

type AppChat = Chat<AppUIMessage>
type AnyToolCall = Parameters<
  ChatOnToolCallCallback<AppUIMessage>
>[0]['toolCall']
type ToolCall = Exclude<
  AnyToolCall,
  | { dynamic: true }
  | {
      toolName:
        | 'ask_user'
        | 'delete_file'
        | 'edit_file'
        | 'execute'
        | 'run_command'
    }
>
type HostedToolName = Exclude<ToolCall['toolName'], 'query' | 'web_search'>

export interface ToolContext {
  chat: AppChat
  connectionResourceId: string
  signal: AbortSignal
}

export type HostedTools<R> = {
  [Name in HostedToolName]?: (
    call: Extract<ToolCall, { toolName: Name }>,
    context: ToolContext
  ) => Effect.Effect<ChatTools[Name]['output'], unknown, R>
}

export interface ChatToolHost<R> {
  capture: (event: string, properties?: Record<string, unknown>) => void
  checkWrite: (
    input: ChatTools['execute']['input']
  ) => Effect.Effect<unknown, unknown, R>
  isOwnConnection: (
    connectionId: string,
    connectionResourceId: string
  ) => boolean
  logged: <A, E, Requirements>(
    tool: keyof ChatTools,
    input: ChatTools[keyof ChatTools]['input'],
    run: Effect.Effect<A, E, Requirements>
  ) => Effect.Effect<A, E, Requirements>
  prepareRead: (
    input: ChatTools['query']['input']
  ) => Effect.Effect<
    { run: Effect.Effect<ChatTools['query']['output'], unknown, R> },
    unknown,
    R
  >
  prepareWrite: (
    input: ChatTools['execute']['input']
  ) => Effect.Effect<
    { run: Effect.Effect<ChatTools['execute']['output'], unknown, R> },
    unknown,
    R
  >
  providerId: (chatId: string) => Effect.Effect<string | undefined>
  refused: (
    tool: keyof ChatTools,
    input: ChatTools[keyof ChatTools]['input'],
    errorText: string
  ) => Effect.Effect<void>
  resumed: (chatId: string) => void
  tools: HostedTools<R>
}

export const RELAYED_OWN_ONLY =
  "A message from another chat may only read this chat's own connection. Answer with what you can read here; the user can ask in a chat of that connection."
export const READ_ONLY =
  "This chat only reads that connection: change data or schema only in the chat's own connection. Tell the user and suggest they open a chat in that connection to make the change; its card offers them one."

export const UNSUPPORTED =
  'This app does not run that tool. Use another one, or tell the user it is available in the Tamery desktop app.'

export type ChatToolRuns<R> = ReturnType<typeof createChatToolRuns<R>>

export const createChatToolRuns = <R>({
  claims,
  host,
}: {
  claims: ToolCallClaims
  host: ChatToolHost<R>
}) => {
  const runs = new Map<string, AbortController>()
  const stoppedChatsStore = createStore<Record<string, true>>({})

  const proceed = (chatId: string) => {
    if (stoppedChatsStore.get()[chatId]) {
      stoppedChatsStore.set((chats) => omit(chats, [chatId]))
    }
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

  const getReadOutput = Effect.fn(function* getReadOutput(
    chat: AppChat,
    toolCall: ToolCall,
    signal: AbortSignal,
    connectionResourceId: string
  ) {
    switch (toolCall.toolName) {
      case 'query': {
        return yield* Effect.raceFirst(
          Effect.andThen(host.prepareRead(toolCall.input), ({ run }) => run),
          untilAborted(signal)
        )
      }
      case 'web_search': {
        const providerId = yield* host.providerId(chat.id)
        return yield* Effect.andThen(ApiClient, (api) =>
          api.SearchWeb({
            chatId: chat.id,
            providerId,
            query: toolCall.input.query,
          })
        ).pipe(Effect.raceFirst(untilAborted(signal)))
      }
      default: {
        // WARN(cast): `host.tools` pairs each name with its own call and output; TypeScript cannot correlate a union `toolName` with the indexed handler.
        const handler = host.tools[toolCall.toolName] as
          | ((
              call: ToolCall,
              context: ToolContext
            ) => Effect.Effect<unknown, unknown, R>)
          | undefined
        if (!handler) {
          return yield* Effect.fail(
            new ToolCallRefused({ message: UNSUPPORTED })
          )
        }
        return yield* handler(toolCall, { chat, connectionResourceId, signal })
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
      !host.isOwnConnection(toolCall.input.connectionId, connectionResourceId)
    ) {
      yield* host.refused(toolCall.toolName, toolCall.input, RELAYED_OWN_ONLY)
      fail(chat, toolCall.toolName, toolCall.toolCallId, RELAYED_OWN_ONLY)
      return
    }
    const result = yield* Effect.exit(
      claims.keep(
        chat.id,
        toolCall,
        host
          .logged(
            toolCall.toolName,
            toolCall.input,
            getReadOutput(
              chat,
              toolCall,
              getSignal(chat.id),
              connectionResourceId
            )
          )
          .pipe(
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
    host.capture('ai_chat_tool_run', {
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

  const chatToolRuns = {
    answer: Effect.fn(function* answer(
      chat: AppChat,
      toolCall: AnyToolCall,
      connectionResourceId: string
    ) {
      if (
        toolCall.dynamic ||
        toolCall.toolName === 'ask_user' ||
        toolCall.toolName === 'delete_file' ||
        toolCall.toolName === 'edit_file' ||
        toolCall.toolName === 'run_command'
      ) {
        return
      }
      if (toolCall.toolName === 'execute') {
        const errorText = host.isOwnConnection(
          toolCall.input.connectionId,
          connectionResourceId
        )
          ? yield* host.checkWrite(toolCall.input).pipe(
              Effect.as(null),
              Effect.catchCause((cause) =>
                Effect.succeed(toError(Cause.squash(cause)).message)
              )
            )
          : READ_ONLY
        if (
          !errorText ||
          !claims.decide(chat, toolCall.toolCallId, chat.messages)
        ) {
          return
        }
        if (yield* claims.claim(chat.id, toolCall.toolCallId, 'execute')) {
          host.resumed(chat.id)
          yield* host.refused('execute', toolCall.input, errorText)
          fail(chat, toolCall.toolName, toolCall.toolCallId, errorText)
        }
        return
      }
      if (yield* claims.claimRead(chat.id, connectionResourceId, toolCall)) {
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
        claims.decide(chat, toolCallId, transcript) &&
        (yield* claims.claim(chat.id, toolCallId, 'ask_user', true))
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
      const call = yield* (retry ? claims.retry : claims.resume)({
        chat,
        connectionResourceId,
        part,
        transcript,
      })
      if (call) {
        host.resumed(chat.id)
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
        !claims.decide(chat, toolCallId, transcript) ||
        !(yield* claims.claim(chat.id, toolCallId, 'execute'))
      ) {
        return
      }
      host.resumed(chat.id)
      yield* host.refused('execute', input, SKIPPED)
      fail(chat, 'execute', toolCallId, SKIPPED)
    }),
    forget: (chatId: string) => {
      runs.delete(chatId)
      proceed(chatId)
    },
    isStopped: (chatId: string) => !!stoppedChatsStore.get()[chatId],
    proceed,
    signal: getSignal,
    stoppedStore: stoppedChatsStore,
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
        !claims.decide(chat, toolCallId, transcript) ||
        !(yield* claims.claim(chat.id, toolCallId, 'execute', byUser))
      ) {
        return
      }
      host.resumed(chat.id)
      if (
        !approved ||
        !host.isOwnConnection(input.connectionId, connectionResourceId)
      ) {
        const errorText = approved ? READ_ONLY : DECLINED
        yield* host.refused('execute', input, errorText)
        fail(chat, 'execute', toolCallId, errorText)
        return
      }
      const result = yield* Effect.exit(
        host.logged(
          'execute',
          input,
          Effect.raceFirst(
            Effect.andThen(host.prepareWrite(input), ({ run }) => run),
            untilAborted(getSignal(chat.id))
          )
        )
      )
      if (byUser) {
        host.capture('ai_chat_write_run', { success: Exit.isSuccess(result) })
      }
      if (Exit.isFailure(result)) {
        fail(chat, 'execute', toolCallId, failureMessage(result.cause))
        return
      }
      void chat.addToolOutput({
        output: result.value,
        tool: 'execute',
        toolCallId,
      })
    }),
  }

  return chatToolRuns
}
