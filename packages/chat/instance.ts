import { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import type { Api } from '@tamery/api-contract/client'
import { ApiClient } from '@tamery/api-contract/client'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import type {
  ChatOnErrorCallback,
  ChatOnFinishCallback,
  UIMessageChunk,
} from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Context, Effect, Stream } from 'effect'
import { SecureRandom } from 'effect/crypto'

import type { LocalChange } from './local-changes'
import type { ChatToolRuns } from './tool-runs'

type StreamChatPayload = Parameters<Api['StreamChat']>[0]

export type ResumeOf = NonNullable<StreamChatPayload['resumeOf']>

export interface ChatResume {
  pick: ChatSend['pick']
  resumeOf: ResumeOf
}

export interface ChatInstanceData {
  chatId: string
  connectionResourceId: string
  model?: string
  subagent?: { parentChatId: string; title: string }
}

export interface FailedProvider {
  id: string
  status: AiProviderStatus
}

export interface ChatSend {
  abortSignal: AbortSignal | undefined
  messageId: string | undefined
  messages: AppUIMessage[]
  pick: { effort?: StreamChatPayload['effort']; fast?: boolean; model: string }
  resumeOf: ResumeOf | undefined
  stream: (
    failedProviders?: FailedProvider[]
  ) => Effect.Effect<ReadableStream<UIMessageChunk>, unknown, ApiClient>
  trigger: 'regenerate-message' | 'submit-message'
}

export interface ChatInstanceHost<R> {
  local: () => Promise<
    Pick<StreamChatPayload, 'commandShell' | 'hasFolder' | 'localTools'>
  >
  modelPick: (model?: string) => ChatSend['pick']
  onError?: ChatOnErrorCallback
  onFinish?: ChatOnFinishCallback<AppUIMessage>
  providerId: (chatId: string) => Effect.Effect<string | undefined>
  runtime: {
    context: () => Promise<Context.Context<R | ApiClient>>
    runPromise: <A, E>(effect: Effect.Effect<A, E, R | ApiClient>) => Promise<A>
  }
  send?: (
    send: ChatSend
  ) => Effect.Effect<ReadableStream<UIMessageChunk>, unknown, R | ApiClient>
}

export const createChatInstance = <R>({
  autoApprove,
  autoApproveFile,
  data,
  host,
  toolRuns,
}: {
  autoApprove: (input: {
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    input: ChatTools['execute']['input']
    toolCallId: string
    transcript: AppUIMessage[]
  }) => Effect.Effect<void, unknown, R | ApiClient>
  autoApproveFile: (input: {
    change: LocalChange
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    transcript: AppUIMessage[]
  }) => Effect.Effect<void, never, R | ApiClient>
  data: ChatInstanceData
  host: ChatInstanceHost<R>
  toolRuns: ChatToolRuns<R>
}): Chat<AppUIMessage> => {
  const getLocal = () => (data.subagent ? Promise.resolve({}) : host.local())

  const chat: Chat<AppUIMessage> = new Chat<AppUIMessage>({
    generateId: SecureRandom.uuidV7Unsafe,
    id: data.chatId,
    onError: host.onError,
    onFinish: host.onFinish,
    onToolCall: ({ toolCall }) => {
      void host.runtime.runPromise(
        toolRuns.answer(chat, toolCall, data.connectionResourceId)
      )
      if (!toolCall.dynamic && toolCall.toolName === 'execute') {
        void host.runtime.runPromise(
          autoApprove({
            chat,
            connectionResourceId: data.connectionResourceId,
            input: toolCall.input,
            toolCallId: toolCall.toolCallId,
            transcript: chat.messages,
          })
        )
      }
      if (
        !toolCall.dynamic &&
        (toolCall.toolName === 'delete_file' ||
          toolCall.toolName === 'edit_file' ||
          toolCall.toolName === 'run_command')
      ) {
        void host.runtime.runPromise(
          autoApproveFile({
            change: toolCall,
            chat,
            connectionResourceId: data.connectionResourceId,
            transcript: chat.messages,
          })
        )
      }
    },
    // WARN(race): A read that answers after Stop completes the step; without this gate the SDK sends the stopped turn on.
    sendAutomaticallyWhen: (options) =>
      !toolRuns.isStopped(data.chatId) &&
      lastAssistantMessageIsCompleteWithToolCalls(options),
    transport: {
      reconnectToStream: async ({ abortSignal }) => {
        const pick = host.modelPick(data.model)
        const providerId = await host.runtime.runPromise(
          host.providerId(data.chatId)
        )
        const local = await getLocal()
        const [probe, chunks] = Stream.toReadableStreamWith(
          Stream.unwrap(
            ApiClient.pipe(
              Effect.map((api) =>
                api.AttachChatStream({
                  chatId: data.chatId,
                  providerId,
                  ...local,
                  ...pick,
                })
              )
            )
          ),
          await host.runtime.context(),
          { signal: abortSignal }
        ).tee()
        const reader = probe.getReader()
        const { done } = await reader.read()
        void reader.cancel()
        return done ? null : chunks
      },
      sendMessages: ({ abortSignal, body, messageId, messages, trigger }) => {
        const { resume } = (body ?? {}) as { resume?: ChatResume }
        const last = messages.at(-1)
        // WARN(engine): The SDK sends a turn's automatic continuations with the same body; only the resumed request names the pause.
        const resumeOf =
          last &&
          (last.role === 'user' || resume?.resumeOf.answerIds.includes(last.id))
            ? resume?.resumeOf
            : undefined
        // WARN(race): An automatic continuation gated before Stop arrives here after it, so only a user's message or regenerate lifts the stop.
        if (
          trigger === 'regenerate-message' ||
          messages.at(-1)?.role === 'user'
        ) {
          toolRuns.proceed(data.chatId)
        }
        const pick = resume?.pick ?? host.modelPick(data.model)
        const stream = Effect.fn(function* stream(
          failedProviders: FailedProvider[] = []
        ) {
          const providerId = yield* host.providerId(data.chatId)
          const local = yield* Effect.promise(getLocal)
          const api = yield* ApiClient
          return Stream.toReadableStreamWith(
            api.StreamChat({
              chatId: data.chatId,
              connectionResourceId: data.connectionResourceId,
              failedProviders: failedProviders.map(({ id, status }) => ({
                id,
                status,
              })),
              messages: messages.slice(-1),
              providerId,
              resumeOf,
              subagent: data.subagent,
              ...local,
              ...pick,
            }),
            Context.empty(),
            { signal: abortSignal }
          )
        })
        return host.runtime.runPromise(
          host.send
            ? host.send({
                abortSignal,
                messageId,
                messages,
                pick,
                resumeOf,
                stream,
                trigger,
              })
            : stream()
        )
      },
    },
  })
  return chat
}
