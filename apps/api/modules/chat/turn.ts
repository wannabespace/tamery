import {
  afterCompaction,
  ChatStream,
  getCandidateContext,
  getProviderStatus,
  needsCompaction,
  pickChatModel,
} from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import type {
  ChatEffort,
  ChatModelPick,
  ChatProvider,
  PayingKey,
} from '@tamery/ai/models'
import { AUTO_MODEL, getCompactAt, TAMERY_ACCOUNT } from '@tamery/ai/models'
import type { AiProviderStatus } from '@tamery/shared/ai-provider'
import { AiFeature } from '@tamery/ai/usage'
import type { TelemetryOptions } from 'ai'
import { isToolUIPart } from 'ai'
import { Context, Effect, Layer } from 'effect'

import { AiProviders, Credits, PaidCallsBusy } from '~/modules/billing'
import type { AiPayer } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ModelUnavailable } from './errors'
import { ChatPersist } from './persist'
import type { ChatSession } from './session'
import { ChatSuggestion } from './suggestion'
import { ChatTitle } from './title'

const make = Effect.gen(function* makeChatTurn() {
  const background = yield* BackgroundWork
  const chatStream = yield* ChatStream
  const credits = yield* Credits
  const aiProviders = yield* AiProviders
  const persist = yield* ChatPersist
  const attachments = yield* Attachments
  const compaction = yield* ChatCompaction
  const titles = yield* ChatTitle
  const suggestions = yield* ChatSuggestion

  const compactFor = Effect.fn(function* compactFor({
    compactAt,
    ...data
  }: {
    chatId: string
    compactAt: number
    history: AppUIMessage[]
    key: PayingKey
    telemetry?: TelemetryOptions
    userId: string
  }) {
    const stored = yield* compaction.get(data)
    return data.history.at(-1)?.role === 'user' &&
      needsCompaction(afterCompaction(data.history, stored), compactAt)
      ? yield* compaction.compact({ ...data, previous: stored })
      : stored
  })

  return {
    // WARN: Claims the chat first, so a request that loses the race writes and pays for nothing.
    start: Effect.fn(function* start(data: {
      chat: Effect.Success<ReturnType<ChatSession['Service']['ensureChat']>>
      chatId: string
      fellBackFrom?: string
      payer: AiPayer
      persistTurn?: Effect.Effect<void>
      settings: {
        effort?: ChatEffort
        fast?: boolean
        model?: ChatModelPick
      }
      userId: string
    }) {
      const turn = yield* chatStream.begin(data.chatId)
      if (!turn) {
        return null
      }
      const owner = { chatId: data.chatId, userId: data.userId }
      const isTamery = (provider: ChatProvider) =>
        provider.key === TAMERY_ACCOUNT
      const paysTamery = data.payer.providers.some(isTamery)
      let end: Effect.Effect<void> = Effect.void
      const { release, stopped: isStopped } = turn
      let asked: string | undefined
      const endStopped = Effect.gen(function* endStopped() {
        yield* release
        yield* end
        yield* persist.markStopped({ ...owner, messageId: asked })
        return null
      })
      return yield* Effect.gen(function* setUpTurn() {
        const held = paysTamery && (yield* credits.hold(data.userId, turn.id))
        if (held) {
          end = Effect.asVoid(credits.release(data.userId, turn.id))
        }
        const providers =
          held || !paysTamery
            ? data.payer.providers
            : data.payer.providers.filter((provider) => !isTamery(provider))
        if (providers.length === 0) {
          return yield* new PaidCallsBusy()
        }
        if (data.persistTurn) {
          yield* data.persistTurn
        }
        const history = yield* persist.loadMessages(owner)
        const last = history.at(-1)
        if (
          !data.persistTurn &&
          (last?.role !== 'user' || last.metadata?.stopped)
        ) {
          yield* release
          yield* end
          return null
        }
        asked = history.findLast((message) => message.role === 'user')?.id
        if (yield* isStopped) {
          return yield* endStopped
        }

        if (!data.chat.title) {
          yield* background.fork(
            titles.persist({ ...owner, messages: history, payer: data.payer })
          )
        }

        const scope = { ...owner, feature: AiFeature.Chat }
        const pick = yield* pickChatModel({
          effort: data.settings.effort,
          messages: history,
          model: data.settings.model ?? AUTO_MODEL,
          onJevUsage: (rater) => data.payer.recordJev(scope, rater),
          providers,
        })
        if (!pick) {
          return yield* new ModelUnavailable()
        }
        if (yield* isStopped) {
          return yield* endStopped
        }
        const [first] = pick.candidates
        const sent = yield* attachments.forModel(history)
        const compacted = yield* compactFor({
          ...owner,
          compactAt: getCompactAt(
            getCandidateContext(first),
            data.chat.compactAt
          ),
          history: sent,
          key: first.provider.key,
          telemetry: data.payer.telemetry(scope, () => !isTamery(first.provider)),
        })
        const setStatus = (
          provider: ChatProvider,
          status: AiProviderStatus | null
        ) =>
          background.fork(aiProviders.setStatus(data.userId, provider.id, status))

        const stream = yield* turn.start({
          ...pick,
          connection: data.chat.connection,
          fellBackFrom: data.fellBackFrom ? [data.fellBackFrom] : [],
          fast: data.settings.fast,
          isSubagent: data.chat.isSubagent,
          messages: afterCompaction(sent, compacted),
          onFinish: Effect.fn(function* onFinish(message: AppUIMessage) {
            yield* persist
              .persistMessage({ ...owner, message })
              .pipe(Effect.ensuring(end))
            const answered = providers.find(
              ({ id }) => id === message.metadata?.provider?.id
            )
            if (answered?.status && !isTamery(answered)) {
              yield* setStatus(answered, null)
            }
            const lastPart = message.parts.at(-1)
            const isAnswered = !(lastPart && isToolUIPart(lastPart))
            if (
              !data.chat.isSubagent &&
              !message.metadata?.stopped &&
              isAnswered
            ) {
              yield* background.fork(
                suggestions.persist({
                  ...owner,
                  history,
                  message,
                  payer: data.payer,
                })
              )
            }
          }),
          onProviderFailed: (provider, error) => {
            if (!isTamery(provider)) {
              Effect.runFork(setStatus(provider, getProviderStatus(error)))
            }
          },
          summary: compacted?.summary,
          telemetry: (answering) =>
            data.payer.telemetry(scope, () => !isTamery(answering())),
        })
        return stream ?? (yield* endStopped)
      }).pipe(Effect.onError(() => Effect.andThen(release, end)))
    }),
  }
})

export class ChatTurn extends Context.Service<
  ChatTurn,
  Effect.Success<typeof make>
>()('chat/ChatTurn') {
  static readonly layer = Layer.effect(this, make)
}
