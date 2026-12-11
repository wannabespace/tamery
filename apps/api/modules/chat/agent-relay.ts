import { getAgentHistory, isAgentQuestion } from '@tamery/ai/agent/history'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage, FailedProvider } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { chatModels } from '@tamery/ai/models/list'
import { AUTO_MODEL, servesModel } from '@tamery/ai/models/settings'
import { ChatStream } from '@tamery/ai/server/features'
import type { AgentChunk } from '@tamery/api-contract/chat/schemas'
import type { AiAccess } from '@tamery/api-contract/context'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { AgentLimitReached } from '@tamery/shared/errors/chat'
import { whenAborted } from '@tamery/shared/utils'
import { runInBackground } from '@tamery/shared/utils/background'
import type { InferUIMessageChunk } from 'ai'
import { readUIMessageStream } from 'ai'
import type { Cause } from 'effect'
import {
  Context,
  Effect,
  identity,
  Layer,
  Queue,
  Schedule,
  Stream,
} from 'effect'
import { SecureRandom } from 'effect/crypto'

import { AiProviders } from '~/modules/billing'
import type { AiProviderRow } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { PostHog } from '~/platform/posthog'

import type { AgentPush } from './agent-hosts'
import { AgentHosts } from './agent-hosts'
import { ChatPersist } from './persist'
import { chatsChannel } from './publishers'
import { storeTitle } from './turn-extras'

type Chunk = InferUIMessageChunk<AppUIMessage>

type AgentRow = Extract<AiProviderRow, { kind: 'agent' }>

type Outcome =
  | 'answered'
  | 'failed'
  | 'limited'
  | 'offline'
  | 'silent'
  | 'stopped'

const STATUS_HOLD_MS = 60_000

const STOP_POLL = '500 millis'

const isDown = ({ kind, status, statusAt }: AiProviderRow) =>
  !!status &&
  (kind === 'tamery' ||
    status === 'invalid' ||
    !statusAt ||
    Date.now() - statusAt.getTime() < STATUS_HOLD_MS)

/** WARN(sync): The window's `leadingAgents`: agents answer only above every enabled, status-free provider of the pick. */
export const getLeadingAgents = (
  providers: readonly AiProviderRow[],
  data: {
    failed: readonly { id: string }[]
    model?: string
    providerId?: string
  }
) => {
  const model = chatModels.find(({ series }) => series === data.model)
  const serves = (row: AiProviderRow) =>
    !data.model ||
    data.model === AUTO_MODEL ||
    (!!model && servesModel(row, model))
  const isOpen = (row: AiProviderRow): row is AgentRow =>
    row.kind === 'agent' &&
    serves(row) &&
    data.failed.every(({ id }) => id !== row.id)
  if (data.providerId !== undefined) {
    return providers.filter(
      (row): row is AgentRow => row.id === data.providerId && isOpen(row)
    )
  }
  const server = providers.findIndex(
    (row) => row.kind !== 'agent' && !isDown(row) && serves(row)
  )
  return providers.filter(
    (row, index): row is AgentRow =>
      (server === -1 || index < server) && isOpen(row)
  )
}

const toChunk = (chunk: typeof AgentChunk.Type): Chunk => {
  switch (chunk.type) {
    case 'tool-input-available':
    case 'tool-output-available':
    case 'tool-output-error': {
      return { ...chunk, dynamic: true, providerExecuted: true }
    }
    case 'tool-approval-response': {
      return { ...chunk, providerExecuted: true }
    }
    default: {
      return chunk
    }
  }
}

const assemble = async (chunks: Chunk[]) => {
  let message: AppUIMessage | undefined
  for await (message of readUIMessageStream<AppUIMessage>({
    stream: Stream.toReadableStream(Stream.fromIterable(chunks)),
  })) {
    // WARN(engine): Each step yields the whole message so far; the last is the answer.
  }
  return message
}

const getClosing = (name: string, push: AgentPush | null): Chunk[] => {
  const answer = push?.answer ?? null
  const failure =
    answer?.kind === 'limited' ? `${name} hit its plan limit.` : null
  const errorText = answer?.kind === 'failed' ? answer.message : failure
  return [
    ...(errorText ? [{ errorText, type: 'error' as const }] : []),
    { type: 'finish-step' },
    {
      messageMetadata: {
        ...(answer?.kind === 'answered' && { agent: answer.report }),
        finishedAt: Date.now(),
      },
      type: 'finish',
    },
  ]
}

const getStatus = (push: AgentPush | null): AiProviderStatus | null => {
  const answer = push?.answer
  if (answer?.kind === 'failed') {
    return answer.status
  }
  return answer?.kind === 'limited' ? 'limited' : null
}

const make = Effect.gen(function* makeAgentRelay() {
  const aiProviders = yield* AiProviders
  const background = yield* BackgroundWork
  const chatEvents = yield* chatsChannel
  const chatStream = yield* ChatStream
  const db = yield* Db
  const hosts = yield* AgentHosts
  const persist = yield* ChatPersist
  const posthog = yield* PostHog

  return {
    /** WARN(contract): A stream when an agent on the user's other computer took the turn, else the providers that failed, so the chat falls back as usual. */
    answer: Effect.fn(function* answer<E>(data: {
      access: Pick<AiAccess['Service'], 'aiProviders' | 'subscription'>
      chat: { isSubagent: boolean; title: string | null }
      chatId: string
      failed: FailedProvider[]
      model?: string
      persistTurn: Effect.Effect<void, E>
      providerId?: string
      turn: AppUIMessage
      user: { id: string }
    }) {
      const failed = [...data.failed]
      const leading =
        data.chat.isSubagent || !isAgentQuestion(data.turn)
          ? []
          : getLeadingAgents(data.access.aiProviders ?? [], data)
      if (leading.length === 0) {
        return { failed, stream: null }
      }
      const owner = { chatId: data.chatId, userId: data.user.id }
      const services = yield* Effect.context<never>()
      const track = (outcome: Outcome) =>
        Effect.sync(() =>
          posthog?.capture({
            distinctId: data.user.id,
            event: 'acp_chat_relayed',
            properties: { outcome },
          })
        )
      const before = yield* persist.loadMessages(owner)
      const asked = before.findIndex(({ id }) => id === data.turn.id)
      const history = getAgentHistory(
        asked === -1 ? before : before.slice(0, asked)
      )
      const turnPersisted = { done: false }

      const recordFailure = (
        agent: AgentRow,
        status: AiProviderStatus,
        since: Date | null
      ) =>
        Effect.andThen(
          since
            ? background.fork(
                aiProviders.recordStatus(data.user.id, agent.id, status, since)
              )
            : Effect.void,
          Effect.sync(() => {
            failed.push({
              id: agent.id,
              kind: 'agent',
              name: agent.name,
              status,
            })
          })
        )

      // WARN(race): Persists and records in the background, never through the reader: a Stop or a window leaving cancels that, and the answer must still be stored.
      const relayAnswer = Effect.fn(function* relayAnswer(input: {
        agent: AgentRow
        pushes: Stream.Stream<AgentPush, unknown>
        signal: AbortSignal
        since: Date
      }) {
        const queue = yield* Queue.unbounded<Chunk, Cause.Done>()
        const sent: Chunk[] = []
        const emit = (chunks: Chunk[]) => {
          sent.push(...chunks)
          Queue.offerAllUnsafe(queue, chunks)
        }
        emit([
          {
            messageId: SecureRandom.uuidV7Unsafe(),
            messageMetadata: {
              failedProviders: failed,
              provider: {
                id: input.agent.id,
                kind: 'agent',
                name: input.agent.name,
              },
              startedAt: Date.now(),
            },
            type: 'start',
          },
          { type: 'start-step' },
        ])
        const finish = Effect.fn(function* finish(push: AgentPush | null) {
          const closing = getClosing(input.agent.name, push)
          const message = yield* Effect.promise(() =>
            assemble([
              ...sent,
              ...closing.filter(({ type }) => type !== 'error'),
            ])
          )
          if (message) {
            yield* persist
              .persistMessage({ ...owner, message })
              .pipe(Effect.flatten)
          }
          const status = getStatus(push)
          yield* Effect.all(
            [
              track(push?.answer?.kind ?? 'stopped'),
              push
                ? background.fork(
                    aiProviders.recordStatus(
                      data.user.id,
                      input.agent.id,
                      status,
                      input.since
                    )
                  )
                : Effect.void,
              data.chat.title
                ? Effect.void
                : background.fork(
                    storeTitle(
                      { chatEvents, db },
                      {
                        ...owner,
                        messages: [data.turn],
                        payer:
                          data.providerId === undefined
                            ? aiProviders.payFor({
                                ...data.access,
                                user: data.user,
                              })
                            : Effect.succeed(null),
                      }
                    )
                  ),
            ],
            { discard: true }
          )
          emit(closing)
        })
        runInBackground(
          Effect.runPromiseWith(services)(
            input.pushes.pipe(
              Stream.takeUntil((push) => push.answer !== null),
              Stream.interruptWhen(whenAborted(input.signal)),
              Stream.runFold(
                (): AgentPush | null => null,
                (_last, push) => {
                  emit(push.chunks.map(toChunk))
                  return push
                }
              ),
              Effect.orElseSucceed(() => null),
              Effect.andThen(finish),
              Effect.ensuring(Queue.end(queue))
            )
          )
        )
        return Stream.toReadableStream(Stream.fromQueue(queue))
      })

      const attempt = Effect.fn(function* attempt(agent: AgentRow) {
        const since = new Date()
        const relayed = yield* hosts.relay(data.user.id, {
          agentId: agent.agentId,
          chatId: data.chatId,
          fresh: asked !== -1,
          history,
          text: textFromMessage(data.turn),
          turnId: SecureRandom.uuidV7Unsafe(),
        })
        if (!relayed) {
          yield* recordFailure(agent, 'unavailable', null)
          yield* track('offline')
          return null
        }
        const claim = yield* chatStream.begin(data.chatId)
        if (!claim) {
          return 'busy' as const
        }
        const readable = Stream.toReadableStreamWith(relayed, services)
        const reader = readable.getReader()
        const opening: AgentPush[] = []
        let heard = false
        const readFirstWord = Effect.promise(() => reader.read()).pipe(
          Effect.map(({ done, value }) => {
            if (done) {
              return 'silent' as const
            }
            heard = true
            opening.push(value)
            return value.chunks.length > 0 || value.answer ? value : null
          }),
          Effect.repeat({ until: (value) => value !== null }),
          Effect.raceFirst(
            Effect.sleep(CHAT_LIMITS.firstWordMs).pipe(
              Effect.andThen(() =>
                heard ? Effect.never : Effect.succeed('silent' as const)
              )
            )
          ),
          Effect.raceFirst(
            claim.stopped.pipe(
              Effect.repeat({
                schedule: Schedule.spaced(STOP_POLL),
                until: Boolean,
              }),
              Effect.as('stopped' as const)
            )
          )
        )
        const stop = Effect.gen(function* stop() {
          yield* Effect.promise(() => reader.cancel())
          yield* persist.markStopped({ ...owner, messageId: data.turn.id })
          yield* claim.release
          yield* track('stopped')
          return new ReadableStream<Chunk>({ start: (c) => c.close() })
        })
        return yield* Effect.gen(function* startRelay() {
          if (!turnPersisted.done) {
            yield* data.persistTurn
            turnPersisted.done = true
          }
          const first = yield* readFirstWord
          if (first === 'stopped') {
            return yield* stop
          }
          if (first === 'silent') {
            yield* Effect.promise(() => reader.cancel())
            yield* recordFailure(agent, 'unavailable', since)
            yield* track('silent')
            return null
          }
          const ended = opening.every(({ chunks }) => chunks.length === 0)
            ? first.answer
            : null
          if (ended?.kind === 'failed') {
            yield* recordFailure(agent, ended.status, since)
            yield* track('failed')
            return null
          }
          if (ended?.kind === 'limited') {
            yield* recordFailure(agent, 'limited', since)
            yield* track('limited')
            return yield* new AgentLimitReached({
              message: `${agent.name} hit its plan limit. Wait for it to reset, or pick another provider for this chat.`,
            })
          }
          reader.releaseLock()
          const relayedAnswer = yield* claim.relay((signal) =>
            relayAnswer({
              agent,
              pushes: Stream.fromIterable(opening).pipe(
                Stream.concat(
                  Stream.fromReadableStream({
                    evaluate: () => readable,
                    onError: identity,
                  })
                )
              ),
              signal,
              since,
            })
          )
          return relayedAnswer ?? (yield* stop)
        }).pipe(
          Effect.onExit((exit) =>
            exit._tag === 'Success' && exit.value ? Effect.void : claim.release
          )
        )
      })

      for (const agent of leading) {
        const stream = yield* attempt(agent)
        if (stream === 'busy') {
          return { failed, stream: null }
        }
        if (stream) {
          return { failed, stream }
        }
      }
      return { failed, stream: null }
    }),
  }
})

export class AgentRelay extends Context.Service<
  AgentRelay,
  Effect.Success<typeof make>
>()('chat/AgentRelay') {
  static readonly layer = Layer.effect(this, make)
}
