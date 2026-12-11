import { NodeRedis } from '@effect/platform-node'
import { runInBackground } from '@tamery/shared/utils/background'
import type { InferUIMessageChunk } from 'ai'
import { createRedisAdapter } from 'ai-resumable-stream/adapters/redis'
import { createResumableUIMessageStream } from 'ai-resumable-stream/ai-sdk'
import { Cause, Context, Effect, Layer, Schedule } from 'effect'
import { SecureRandom } from 'effect/crypto'

import type { AppUIMessage } from '../../message'
import { failureReason } from '../../message'
import { getProviderStatus, logProviderError } from '../../provider-error'
import { RESUMABLE_TOOLS } from '../../tools'
import { redisSubscriber } from '../redis-subscriber'
import type { ChatStepInput } from './chat-step'
import { streamChatStep } from './chat-step'

const SETUP = 'setup:'
const STOPPED = 'stopped:'
const SETUP_SECONDS = 300
const STREAM_SECONDS = 3600
const SETUP_WAIT_MS = 30_000
const SETUP_POLL_MS = 250
/** WARN(sync): A resumable read's claim renews while it runs (`RENEW_MS` in the app's `tool-call-claim.ts`); any other call's claim never frees early, or it could run twice. */
const RESUMABLE_CLAIM_SECONDS = 60
const CLAIM_SECONDS = 3600

const SWAP = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('set', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0`
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('del', KEYS[1]) end return 0`

const RESUMES = ':resumes'

const key = (chatId: string) => `ai:chat-stream:${chatId}`
const toolCallKey = (chatId: string, toolCallId: string) =>
  `ai:tool-call:${chatId}:${toolCallId}`

const setupPoll = Schedule.spaced(SETUP_POLL_MS).pipe(
  Schedule.upTo({ duration: SETUP_WAIT_MS })
)

const isPreparing = (value: string) =>
  value.startsWith(SETUP) || value.startsWith(STOPPED)

type Chunk = InferUIMessageChunk<AppUIMessage>

type Answer = ReadableStream<Chunk>

type ChatStreamInput = Omit<
  ChatStepInput,
  'abortSignal' | 'onEnd' | 'onError'
> & {
  onFinish: (message: AppUIMessage, hasFailed: boolean) => Effect.Effect<void>
}

const make = Effect.gen(function* makeChatStream() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const runSync = Effect.runSyncWith(yield* Effect.context<never>())
  const subscriber = yield* redisSubscriber

  const resumable = createResumableUIMessageStream({
    adapter: createRedisAdapter({ publisher: redis, subscriber }),
    waitUntil: runInBackground,
  })

  const activeStream = {
    claim: (chatId: string, value: string) =>
      Effect.promise(() =>
        redis.set(key(chatId), value, {
          condition: 'NX',
          expiration: { type: 'EX', value: SETUP_SECONDS },
        })
      ).pipe(Effect.map(Boolean)),
    get: (chatId: string) => Effect.promise(() => redis.get(key(chatId))),
    release: (chatId: string, value: string) =>
      Effect.promise(() =>
        redis.eval(RELEASE, { arguments: [value], keys: [key(chatId)] })
      ).pipe(Effect.asVoid),
    swap: (chatId: string, from: string, to: string, seconds: number) =>
      Effect.promise(() =>
        redis.eval(SWAP, {
          arguments: [from, to, String(seconds)],
          keys: [key(chatId)],
        })
      ).pipe(Effect.map((swapped) => swapped === 1)),
  }

  const claimChat = (chatId: string, value: string) =>
    Effect.gen(function* claimAttempt() {
      if (yield* activeStream.claim(chatId, value)) {
        return 'claimed'
      }
      return (yield* activeStream.get(chatId))?.startsWith(STOPPED)
        ? 'stopping'
        : 'taken'
    }).pipe(
      Effect.repeat({
        schedule: setupPoll,
        while: (attempt) => attempt === 'stopping',
      }),
      Effect.map((attempt) => attempt === 'claimed')
    )

  return {
    claimToolCall: Effect.fn(function* claimToolCall(data: {
      chatId: string
      resumes: boolean
      toolCallId: string
      toolName: string
      windowId: string
    }) {
      const seconds = RESUMABLE_TOOLS.has(data.toolName)
        ? RESUMABLE_CLAIM_SECONDS
        : CLAIM_SECONDS
      const callKey = toolCallKey(data.chatId, data.toolCallId)
      // WARN(contract): The hold time and whether the user took the call after Stop are part of the owner, so a renewal cannot change either.
      const owner = `${seconds}:${data.windowId}${data.resumes ? RESUMES : ''}`
      const claimed = yield* Effect.promise(() =>
        redis.set(callKey, owner, {
          condition: 'NX',
          expiration: { type: 'EX', value: seconds },
        })
      )
      return (
        !!claimed ||
        (yield* Effect.promise(() =>
          redis.eval(SWAP, {
            arguments: [owner, owner, String(seconds)],
            keys: [callKey],
          })
        )) === 1
      )
    }),
    resumesStop: (chatId: string, toolCallIds: string[]) =>
      toolCallIds.length === 0
        ? Effect.succeed(false)
        : Effect.promise(() =>
            redis.mGet(toolCallIds.map((id) => toolCallKey(chatId, id)))
          ).pipe(
            Effect.map((owners) =>
              owners.some((owner) => owner?.endsWith(RESUMES))
            )
          ),
    /** WARN(contract): Call before anything about the turn is written or paid for, and `release` the claim when setup ends without streaming. */
    begin: Effect.fn(function* begin(chatId: string) {
      const id = SecureRandom.uuidV7Unsafe()
      if (!(yield* claimChat(chatId, SETUP + id))) {
        return null
      }
      const open = Effect.fn(function* open(
        answer: (signal: AbortSignal) => Effect.Effect<Answer>
      ) {
        const abortController = new AbortController()
        const { readable, writable } = new TransformStream<Chunk>()
        // WARN(race): The stream registers before the pointer names it, so an attach that reads the id finds it.
        const { stream } = yield* Effect.promise(() =>
          resumable.startStream(readable, {
            abortController,
            onFinish: () => Effect.runPromise(activeStream.release(chatId, id)),
            streamId: id,
          })
        )
        if (
          !(yield* activeStream.swap(chatId, SETUP + id, id, STREAM_SECONDS))
        ) {
          yield* Effect.promise(() => writable.close())
          return null
        }
        const uiStream = yield* answer(abortController.signal).pipe(
          Effect.onError((cause) =>
            Effect.andThen(
              Effect.promise(() => writable.abort(Cause.squash(cause))),
              activeStream.release(chatId, id)
            )
          )
        )
        const pipe = async () => {
          try {
            await uiStream.pipeTo(writable)
          } catch (error) {
            if (!abortController.signal.aborted) {
              throw error
            }
          }
        }
        runInBackground(pipe())
        return stream
      })
      return {
        id,
        release: Effect.andThen(
          activeStream.release(chatId, SETUP + id),
          activeStream.release(chatId, STOPPED + id)
        ),
        relay: open,
        start: (data: ChatStreamInput) => {
          let hasFailed = false
          return open((abortSignal) =>
            Effect.promise(() =>
              streamChatStep({
                ...data,
                abortSignal,
                onEnd: (message) => data.onFinish(message, hasFailed),
                onError: (error, failed, interrupted) => {
                  hasFailed = true
                  runSync(logProviderError(`chat stream ${id}`, error))
                  if (interrupted) {
                    return 'The answer stopped partway because its provider failed. Send the message again to retry.'
                  }
                  if (!getProviderStatus(error)) {
                    return 'The model refused this message as it is, for example because the chat is too long. Compact the chat or start a new one.'
                  }
                  if (failed.some(({ kind }) => kind !== 'tamery')) {
                    return `None of your providers could answer: ${failed.map((provider) => `${provider.name} ${failureReason(provider)}`).join(', ')}. Their status is in Settings → AI.`
                  }
                  return data.candidates.some(
                    ({ provider }) => provider.kind !== 'tamery'
                  )
                    ? 'None of your providers could answer. Their status is in Settings → AI.'
                    : 'The model could not answer right now. Try again in a moment.'
                },
              })
            )
          )
        },
        stopped: activeStream
          .get(chatId)
          .pipe(Effect.map((value) => value === STOPPED + id)),
      }
    }),
    isRunning: (chatId: string) =>
      activeStream.get(chatId).pipe(Effect.map(Boolean)),
    resume: Effect.fn(function* resume(chatId: string) {
      const streamId = yield* activeStream.get(chatId).pipe(
        Effect.repeat({
          schedule: setupPoll,
          while: (value) => !!value && isPreparing(value),
        })
      )
      if (!streamId || isPreparing(streamId)) {
        return null
      }
      const active = yield* Effect.promise(() =>
        resumable.resumeStream({ streamId })
      )
      if (!active) {
        yield* activeStream.release(chatId, streamId)
      }
      return active
    }),
    stop: Effect.fn(function* stop(chatId: string) {
      const value = yield* activeStream.get(chatId)
      if (!value || value.startsWith(STOPPED)) {
        return
      }
      const streamId = value.startsWith(SETUP)
        ? value.slice(SETUP.length)
        : value
      // WARN(race): `start` may turn the setup into its stream between the read and the swap; that stream is then stopped as one.
      const doneInSetup =
        value !== streamId &&
        ((yield* activeStream.swap(
          chatId,
          value,
          STOPPED + streamId,
          SETUP_SECONDS
        )) ||
          (yield* activeStream.get(chatId)) !== streamId)
      if (!doneInSetup) {
        yield* Effect.promise(() => resumable.stopStream({ streamId }))
      }
    }),
  }
})

export class ChatStream extends Context.Service<
  ChatStream,
  Effect.Success<typeof make>
>()('ai/ChatStream') {
  static readonly layer = Layer.effect(this, make)
}
