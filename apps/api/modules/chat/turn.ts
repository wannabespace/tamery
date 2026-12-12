import type { AppUIMessage, FailedProvider } from '@tamery/ai/message'
import { isLeadTurn } from '@tamery/ai/message'
import type { ChatEffort } from '@tamery/ai/models'
import { AUTO_MODEL, getCompactAt } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import {
  afterCompaction,
  ChatStream,
  getCandidatesContext,
  hasReadFiles,
  needsCompaction,
  pickChatModel,
} from '@tamery/ai/server/features'
import type { ChatCandidate } from '@tamery/ai/server/features'
import type { ChatProvider } from '@tamery/ai/server/models'
import { AiFeature } from '@tamery/ai/usage'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { PaidCallsBusy } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { isToolUIPart } from 'ai'
import { Context, Effect, Exit, Layer } from 'effect'

import { AiProviders, Credits, isTamery } from '~/modules/billing'
import type { AiPayer } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { ChatPersist } from './persist'
import { chatsChannel } from './publishers'
import type { ChatSession } from './session'
import { storeSuggestion, storeTitle } from './turn-extras'

const continueWith = (
  candidates: readonly ChatCandidate[],
  last: AppUIMessage | undefined,
  failedProviders: FailedProvider[] = []
) => {
  const previous = last?.role === 'assistant' ? last.metadata : undefined
  const id = previous?.provider?.id
  return {
    candidates: candidates.toSorted(
      (a, b) => Number(b.provider.id === id) - Number(a.provider.id === id)
    ),
    failedProviders: [...failedProviders, ...(previous?.failedProviders ?? [])],
  }
}

// WARN(contract): A provider the window moved off at its limit comes as failed, and is tried only if nothing else can answer.
const withoutSkipped = <P extends { id: string }>(
  providers: readonly P[],
  failed: FailedProvider[] = []
) => {
  const open = providers.filter(({ id }) =>
    failed.every((provider) => provider.kind === 'agent' || provider.id !== id)
  )
  return open.length > 0 ? open : providers
}

// WARN(race): Under the 300 s setup claim: a setup that outlives it loses the chat to the next request.
const COMPACTION_TIMEOUT_MS = 120_000

const make = Effect.gen(function* makeChatTurn() {
  const background = yield* BackgroundWork
  const chatStream = yield* ChatStream
  const credits = yield* Credits
  const aiProviders = yield* AiProviders
  const persist = yield* ChatPersist
  const attachments = yield* Attachments
  const compaction = yield* ChatCompaction
  const db = yield* Db
  const chatEvents = yield* chatsChannel
  const mcpServers = yield* McpServers

  const compactFor = Effect.fn(function* compactFor({
    compactAt,
    ...data
  }: Omit<Parameters<typeof compaction.compact>[0], 'previous' | 'signal'> & {
    compactAt: number
  }) {
    const stored = yield* compaction.get(data)
    return data.history.at(-1)?.role === 'user' &&
      needsCompaction(afterCompaction(data.history, stored), compactAt)
      ? yield* compaction
          .compact({
            ...data,
            previous: stored,
            signal: AbortSignal.timeout(COMPACTION_TIMEOUT_MS),
          })
          .pipe(
            Effect.catchTag(['ProviderFailure', 'ProviderRefused'], (error) =>
              logProviderError('chat compaction', error).pipe(Effect.as(stored))
            )
          )
      : stored
  })

  const getMcpTools = Effect.fn(function* getMcpTools(data: {
    isSubagent: boolean
    localTools?: Parameters<McpServers['Service']['chatTools']>[1]
    messages: AppUIMessage[]
    userId: string
  }) {
    if (!isLeadTurn(data)) {
      return []
    }
    const servers = yield* mcpServers.chatTools(
      data.userId,
      data.localTools ?? []
    )
    yield* background.fork(servers.refreshStale)
    return servers.tools
  })

  return {
    // WARN(contract): Uninterruptible: an aborted request cut here strands the claim, the paid slot, a half-written turn or a started answer.
    start: Effect.fn(function* start<E = never>(data: {
      chat: Effect.Success<ReturnType<ChatSession['Service']['ensureChat']>>
      chatId: string
      failedProviders?: FailedProvider[]
      commandShell?: 'cmd' | 'sh'
      hasFolder?: boolean
      localTools?: Parameters<McpServers['Service']['chatTools']>[1]
      payer: AiPayer
      persistTurn?: Effect.Effect<void, E>
      settings: {
        effort?: ChatEffort
        fast?: boolean
        model?: string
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
      let held = false
      const holdTamery = Effect.suspend(() =>
        credits.hold(data.userId, turn.id)
      ).pipe(
        Effect.tap((ok) =>
          Effect.sync(() => {
            held = ok
          })
        )
      )
      const end = Effect.suspend(() =>
        held
          ? Effect.asVoid(credits.release(data.userId, turn.id))
          : Effect.void
      )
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
      const markStopped = Effect.suspend(() =>
        persist.markStopped({ ...owner, messageId: asked })
      ).pipe(Effect.as(null))
      // WARN(contract): Null means nothing to stream and is answered with an empty stream; only a lost claim answers null to join the running turn.
      const stream = yield* Effect.gen(function* setUpTurn() {
        const [lead] = data.payer.providers
        const providers =
          isTamery(lead) && !(yield* holdTamery)
            ? data.payer.providers.slice(1)
            : data.payer.providers
        if (providers.length === 0) {
          return yield* Effect.fail(new PaidCallsBusy())
        }
        if (data.persistTurn) {
          yield* data.persistTurn
        }
        const history = yield* persist.loadMessages(owner)
        const last = history.at(-1)
        const question = history.findLast(({ role }) => role === 'user')
        // WARN(race): A continuation after Stop is refused, as a read may finish late, unless its Run or answer cleared the flag (`persistToolOutputs`).
        if (
          question?.metadata?.stopped ||
          (!data.persistTurn && last?.role !== 'user')
        ) {
          return null
        }
        asked = question?.id
        if (yield* isStopped) {
          return yield* markStopped
        }

        if (!data.chat.title) {
          yield* background.fork(
            storeTitle(
              { chatEvents, db },
              {
                ...owner,
                messages: history,
                payer: Effect.succeed(data.payer),
              }
            )
          )
        }

        const scope = { ...owner, feature: AiFeature.Chat }
        const pick = yield* pickChatModel({
          effort: data.settings.effort,
          messages: history,
          model: data.settings.model ?? AUTO_MODEL,
          onJevUsage: (rater) => data.payer.recordJev(scope, rater),
          providers: withoutSkipped(providers, data.failedProviders),
        })
        if (!pick) {
          return yield* Effect.fail(new ModelUnavailable())
        }
        if (yield* isStopped) {
          return yield* markStopped
        }
        const continued = continueWith(pick, last, data.failedProviders)
        const [first, ...rest] = yield* holdOpening(continued.candidates)
        if (!first) {
          return yield* Effect.fail(new PaidCallsBusy())
        }
        const candidates = [first, ...rest] as const
        const sent = yield* attachments.forModel(history)
        const compacted = yield* compactFor({
          ...owner,
          compactAt: getCompactAt(
            getCandidatesContext(candidates),
            data.chat.compactPercent
          ),
          history: sent,
          key: first.provider.key,
          telemetry: data.payer.telemetry(scope, () => first.provider),
        })
        const mcpTools = yield* getMcpTools({
          isSubagent: data.chat.isSubagent,
          localTools: data.localTools,
          messages: history,
          userId: data.userId,
        })
        const recordStatus = (
          provider: ChatProvider,
          status: AiProviderStatus | null,
          at = since
        ) =>
          background.fork(
            aiProviders.recordStatus(data.userId, provider.id, status, at)
          )

        const started = yield* turn.start({
          admit: (provider) =>
            isTamery(provider) && !held ? holdTamery : Effect.succeed(true),
          candidates,
          connection: data.chat.connection,
          failedProviders: continued.failedProviders,
          fast: data.settings.fast,
          commandShell: data.commandShell,
          hasFolder: data.hasFolder,
          isSubagent: data.chat.isSubagent,
          mcpTools,
          messages: afterCompaction(sent, compacted),
          readFiles: hasReadFiles(history),
          onFinish: Effect.fn(function* onFinish(
            message: AppUIMessage,
            hasFailed: boolean
          ) {
            yield* persist
              .persistMessage({ ...owner, message })
              .pipe(Effect.flatten, Effect.ensuring(end))
            if (hasFailed) {
              return
            }
            const answered = providers.find(
              ({ id }) => id === message.metadata?.provider?.id
            )
            if (answered && !isTamery(answered)) {
              // WARN(race): As of now, not the turn's start: one of its models may have failed this turn before another answered.
              yield* recordStatus(answered, null, new Date())
            }
            const lastPart = message.parts.at(-1)
            if (data.chat.isSubagent || (lastPart && isToolUIPart(lastPart))) {
              return
            }
            const stopped = yield* db.query.chatsMessages.findFirst({
              columns: { metadata: true },
              where: { chatId: { eq: data.chatId }, id: { eq: asked } },
            })
            if (!stopped?.metadata?.stopped) {
              yield* background.fork(
                storeSuggestion(persist, {
                  ...owner,
                  history,
                  message,
                  payer: data.payer,
                })
              )
            }
          }, Db.orDie),
          onProviderFailed: (provider, error, status) => {
            Effect.runForkWith(services)(
              Effect.andThen(
                logProviderError(`chat on ${provider.kind}`, error),
                status && !isTamery(provider)
                  ? recordStatus(provider, status)
                  : Effect.void
              )
            )
          },
          summary: compacted?.summary,
          telemetry: (answering) => data.payer.telemetry(scope, answering),
        })
        return started ?? (yield* markStopped)
      }).pipe(
        Effect.onExit((exit) =>
          Exit.isSuccess(exit) && exit.value
            ? Effect.void
            : Effect.andThen(release, end)
        )
      )
      return stream ?? new ReadableStream<never>({ start: (c) => c.close() })
    }, Effect.uninterruptible),
  }
})

export class ChatTurn extends Context.Service<
  ChatTurn,
  Effect.Success<typeof make>
>()('chat/ChatTurn') {
  static readonly layer = Layer.effect(this, make)
}
