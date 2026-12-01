import {
  afterCompaction,
  ChatStream,
  getCandidatesContext,
  getProviderStatus,
  needsCompaction,
  pickChatModel,
} from '@tamery/ai/features'
import type { ChatCandidate } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import type {
  ChatEffort,
  ChatModelPick,
  ChatProvider,
  PayingKey,
} from '@tamery/ai/models'
import { AUTO_MODEL, getCompactAt } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import type { AiProviderStatus } from '@tamery/shared/ai-provider'
import type { FreeChatSpent } from '@tamery/shared/errors/billing'
import { PaidCallsBusy } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import type { TelemetryOptions } from 'ai'
import { isToolUIPart } from 'ai'
import { Context, Effect, Layer } from 'effect'

import { AiProviders, Credits, isTamery, Usage } from '~/modules/billing'
import type { AiPayer } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ChatPersist } from './persist'
import type { ChatSession } from './session'
import { ChatSuggestion } from './suggestion'
import { ChatTitle } from './title'

/** WARN(contract): A step after a tool call starts with the provider that answered the step before, so one answer mixes providers only when that one fails. */
const continueWith = (
  candidates: readonly ChatCandidate[],
  last: AppUIMessage | undefined,
  fellBackFrom: string[] = []
) => {
  const previous = last?.role === 'assistant' ? last.metadata : undefined
  const id = previous?.provider?.id
  return {
    candidates: candidates.toSorted(
      (a, b) => Number(b.provider.id === id) - Number(a.provider.id === id)
    ),
    fellBackFrom: [...fellBackFrom, ...(previous?.fellBackFrom ?? [])],
  }
}

const make = Effect.gen(function* makeChatTurn() {
  const background = yield* BackgroundWork
  const chatStream = yield* ChatStream
  const credits = yield* Credits
  const aiProviders = yield* AiProviders
  const usage = yield* Usage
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
      ? yield* compaction
          .compact({ ...data, previous: stored })
          .pipe(
            Effect.catchTag(['ProviderFailure', 'ProviderRefused'], (error) =>
              logProviderError('chat compaction', error).pipe(Effect.as(stored))
            )
          )
      : stored
  })

  return {
    start: Effect.fn(function* start(data: {
      chat: Effect.Success<ReturnType<ChatSession['Service']['ensureChat']>>
      chatId: string
      fellBackFrom?: string[]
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
      const since = new Date()
      const services = yield* Effect.context<never>()
      const free = data.payer.providers.some((provider) => provider.free)
      let held = false
      let refused: FreeChatSpent | null = null
      let giveBackFree: Effect.Effect<void> = Effect.void
      const holdTamery = Effect.suspend(() =>
        free
          ? usage.takeFreeChat(data.userId).pipe(
              Effect.match({
                onFailure: (spent) => {
                  refused = spent
                  return false
                },
                onSuccess: (giveBack) => {
                  giveBackFree = giveBack
                  return true
                },
              })
            )
          : credits.hold(data.userId, turn.id)
      ).pipe(
        Effect.tap((ok) =>
          Effect.sync(() => {
            held = ok
          })
        )
      )
      const end = Effect.suspend(() =>
        held && !free
          ? Effect.asVoid(credits.release(data.userId, turn.id))
          : Effect.void
      )
      const unanswered = Effect.suspend(() => {
        if (!free) {
          return end
        }
        const giveBack = giveBackFree
        giveBackFree = Effect.void
        return giveBack
      })
      const refusal = () => refused ?? new PaidCallsBusy()
      // WARN(race): Tamery answering first takes its paid slot here even when another provider leads the list; `admit` covers it only as a fallback.
      const holdOpening = Effect.fn(function* holdOpening(
        candidates: ChatCandidate[]
      ) {
        const [opening] = candidates
        return !opening ||
          !isTamery(opening.provider) ||
          held ||
          (yield* holdTamery)
          ? candidates
          : candidates.filter(({ provider }) => !isTamery(provider))
      })
      const { release, stopped: isStopped } = turn
      let asked: string | undefined
      const endStopped = Effect.gen(function* endStopped() {
        yield* release
        yield* unanswered
        yield* persist.markStopped({ ...owner, messageId: asked })
        return null
      })
      return yield* Effect.gen(function* setUpTurn() {
        const [lead] = data.payer.providers
        const providers =
          isTamery(lead) && !(yield* holdTamery)
            ? data.payer.providers.slice(1)
            : data.payer.providers
        if (providers.length === 0) {
          return yield* Effect.fail(refusal())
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
          yield* unanswered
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
          return yield* Effect.fail(new ModelUnavailable())
        }
        if (yield* isStopped) {
          return yield* endStopped
        }
        const continued = continueWith(pick.candidates, last, data.fellBackFrom)
        const [first, ...rest] = yield* holdOpening(continued.candidates)
        if (!first) {
          return yield* Effect.fail(refusal())
        }
        const candidates = [first, ...rest] as const
        const sent = yield* attachments.forModel(history)
        const compacted = yield* compactFor({
          ...owner,
          // WARN(contract): A free reply never compacts: the summary model is paid, and the free context cap already trims the history.
          compactAt: first.provider.free
            ? Infinity
            : getCompactAt(
                getCandidatesContext(candidates),
                data.chat.compactAt
              ),
          history: sent,
          key: first.provider.key,
          telemetry: data.payer.telemetry(scope, () => first.provider),
        })
        const recordStatus = (
          provider: ChatProvider,
          status: AiProviderStatus | null
        ) =>
          background.fork(
            aiProviders.recordStatus(data.userId, provider.id, status, since)
          )

        const stream = yield* turn.start({
          admit: (provider) =>
            isTamery(provider) && !held
              ? holdTamery.pipe(Effect.provideContext(services))
              : Effect.succeed(true),
          auto: pick.auto,
          candidates,
          connection: data.chat.connection,
          fellBackFrom: continued.fellBackFrom,
          fast: data.settings.fast,
          isSubagent: data.chat.isSubagent,
          messages: afterCompaction(sent, compacted),
          onFinish: Effect.fn(function* onFinish(message: AppUIMessage) {
            yield* persist
              .persistMessage({ ...owner, message })
              .pipe(Effect.flatten, Effect.ensuring(end))
            const answered = providers.find(
              ({ id }) => id === message.metadata?.provider?.id
            )
            if (answered && !isTamery(answered)) {
              yield* recordStatus(answered, null)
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
            const status = getProviderStatus(error)
            const recorded =
              status && !isTamery(provider)
                ? recordStatus(provider, status)
                : Effect.void
            Effect.runForkWith(services)(
              Effect.andThen(
                logProviderError(`chat on ${provider.kind}`, error),
                provider.free ? unanswered : recorded
              )
            )
          },
          summary: compacted?.summary,
          telemetry: (answering) => data.payer.telemetry(scope, answering),
        })
        return stream ?? (yield* endStopped)
      }).pipe(Effect.onError(() => Effect.andThen(release, unanswered)))
    }),
  }
})

export class ChatTurn extends Context.Service<
  ChatTurn,
  Effect.Success<typeof make>
>()('chat/ChatTurn') {
  static readonly layer = Layer.effect(this, make)
}
