import {
  afterCompaction,
  chatStream,
  needsCompaction,
  pickChatModel,
} from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatEffort, ChatModelPick, PayingKey } from '@tamery/ai/models'
import { AUTO_MODEL, resolveCompactAt } from '@tamery/ai/models'
import { AiFeature } from '@tamery/ai/usage'
import { runInBackground } from '@tamery/shared/background'
import type { TelemetryOptions } from 'ai'
import { isToolUIPart } from 'ai'
import { Context, Effect, Layer } from 'effect'

import { Credits, PaidCallsBusy } from '~/modules/billing'
import type { AiPayer } from '~/modules/billing'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ModelUnavailable } from './errors'
import { ChatPersist } from './persist'
import type { ChatSession } from './session'
import { ChatSuggestion } from './suggestion'
import { ChatTitle } from './title'

const make = Effect.gen(function* makeChatTurn() {
  const credits = yield* Credits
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
      payer: AiPayer
      persistTurn?: Effect.Effect<void>
      settings: {
        effort?: ChatEffort
        fast?: boolean
        model?: ChatModelPick
      }
      userId: string
    }) {
      const turn = yield* Effect.promise(() => chatStream.begin(data.chatId))
      if (!turn) {
        return null
      }
      const owner = { chatId: data.chatId, userId: data.userId }
      const paidByTamery = data.payer.keys.length === 0
      const end = paidByTamery
        ? credits.release(data.userId, turn.id)
        : Effect.void
      const release = Effect.promise(() => turn.release())
      const isStopped = Effect.promise(() => turn.stopped())
      let asked: string | undefined
      const endStopped = Effect.gen(function* endStopped() {
        yield* release
        yield* end
        yield* persist.markStopped({ ...owner, messageId: asked })
        return null
      })
      return yield* Effect.gen(function* setUpTurn() {
        if (paidByTamery && !(yield* credits.hold(data.userId, turn.id))) {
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
          runInBackground(
            Effect.runPromise(
              titles.persist({ ...owner, messages: history, payer: data.payer })
            )
          )
        }

        const scope = { ...owner, feature: AiFeature.Chat }
        const pick = yield* Effect.promise(() =>
          pickChatModel({
            effort: data.settings.effort,
            keys: data.payer.keys,
            messages: history,
            model: data.settings.model ?? AUTO_MODEL,
            onJevUsage: data.payer.recordJev(scope),
          })
        )
        if (!pick) {
          return yield* new ModelUnavailable()
        }
        if (yield* isStopped) {
          return yield* endStopped
        }
        const telemetry = data.payer.telemetry(scope)
        const sent = yield* attachments.forModel(history)
        const compacted = yield* compactFor({
          ...owner,
          compactAt: resolveCompactAt(pick.model, data.chat.compactAt),
          history: sent,
          key: data.payer.key,
          telemetry,
        })

        const stream = yield* Effect.promise(() =>
          turn.start({
            ...pick,
            connection: data.chat.connection,
            fast: data.settings.fast,
            isSubagent: data.chat.isSubagent,
            messages: afterCompaction(sent, compacted),
            onFinish: async (message) => {
              await Effect.runPromise(
                persist
                  .persistMessage({ ...owner, message })
                  .pipe(Effect.ensuring(end))
              )
              const lastPart = message.parts.at(-1)
              const isAnswered = !(lastPart && isToolUIPart(lastPart))
              if (
                !data.chat.isSubagent &&
                !message.metadata?.stopped &&
                isAnswered
              ) {
                runInBackground(
                  Effect.runPromise(
                    suggestions.persist({
                      ...owner,
                      history,
                      message,
                      payer: data.payer,
                    })
                  )
                )
              }
            },
            summary: compacted?.summary,
            telemetry,
          })
        )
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
