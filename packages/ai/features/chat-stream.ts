import { runInBackground } from '@tamery/shared/background'
import { createRedisAdapter } from 'ai-resumable-stream/adapters/redis'
import { createResumableUIMessageStream } from 'ai-resumable-stream/ai-sdk'
import { Cause, Context, Effect, Layer, Schedule } from 'effect'
import { createClient } from 'redis'
import { v7 } from 'uuid'

import { env } from '../env'
import { CHAT_LIMITS } from '../limits'
import type { AppUIMessage } from '../message'
import { logProviderError, toProviderError } from '../provider-error'
import { RESUMABLE_TOOLS } from '../tools'
import type { ChatStepInput } from './chat-step'
import { streamChatStep } from './chat-step'

const SETUP = 'setup:'
const STOPPED = 'stopped:'
const SETUP_SECONDS = 300
const STREAM_SECONDS = 3600
const SETUP_WAIT_MS = 30_000
const SETUP_POLL_MS = 250
/** WARN: A resumable read's claim is renewed while it runs (`RENEW_MS` in the app's `tool-call-claim.ts`), so a window that closes mid-read frees it this soon; any other call's claim never frees early, or it could run twice. */
const RESUMABLE_CLAIM_SECONDS = 60
const CLAIM_SECONDS = 3600

const SWAP = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('set', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 end return 0`

const key = (chatId: string) => `ai:chat-stream:${chatId}`

const setupPoll = Schedule.spaced(SETUP_POLL_MS).pipe(
  Schedule.upTo({ duration: SETUP_WAIT_MS })
)

const isPreparing = (value: string) =>
  value.startsWith(SETUP) || value.startsWith(STOPPED)

type StepChunk =
  Awaited<ReturnType<typeof streamChatStep>> extends ReadableStream<infer C>
    ? C
    : never

type ChatStreamInput = Omit<
  ChatStepInput,
  'abortSignal' | 'limits' | 'onEnd' | 'onError'
> & { onFinish: (message: AppUIMessage) => Effect.Effect<void> }

const make = Effect.gen(function* makeChatStream() {
  const redis = createClient({
    socket: env.REDIS_CA ? { ca: env.REDIS_CA, tls: true } : undefined,
    url: env.REDIS_URL,
  }).on('error', console.error)
  const subscriber = redis.duplicate().on('error', console.error)
  yield* Effect.addFinalizer(() =>
    Effect.promise(() =>
      Promise.allSettled(
        [redis, subscriber]
          .filter((client) => client.isOpen)
          .map((client) => client.close())
      )
    )
  )
  yield* Effect.promise(() => redis.connect())

  const resumable = createResumableUIMessageStream({
    adapter: createRedisAdapter({ publisher: redis, subscriber }),
    waitUntil: runInBackground,
  })

  const get = (chatId: string) => Effect.promise(() => redis.get(key(chatId)))
  const activeStream = {
    claim: (chatId: string, value: string) =>
      Effect.promise(() =>
        redis.set(key(chatId), value, {
          condition: 'NX',
          expiration: { type: 'EX', value: SETUP_SECONDS },
        })
      ).pipe(Effect.map(Boolean)),
    get,
    release: Effect.fn(function* release(chatId: string, value: string) {
      if ((yield* get(chatId)) === value) {
        yield* Effect.promise(() => redis.del(key(chatId)))
      }
    }),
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
      return (yield* get(chatId))?.startsWith(STOPPED) ? 'stopping' : 'taken'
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
      toolCallId: string
      toolName: string
      windowId: string
    }) {
      const seconds = RESUMABLE_TOOLS.has(data.toolName)
        ? RESUMABLE_CLAIM_SECONDS
        : CLAIM_SECONDS
      const callKey = `ai:tool-call:${data.chatId}:${data.toolCallId}`
      // WARN: The hold time is part of the owner, so a renewal naming another tool is refused instead of changing how long the call is held.
      const owner = `${seconds}:${data.windowId}`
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
    /** WARN: Call before anything about the turn is written or paid for; `release` gives the claim up when setup ends without streaming. */
    begin: Effect.fn(function* begin(chatId: string) {
      const id = v7()
      if (!(yield* claimChat(chatId, SETUP + id))) {
        return null
      }
      return {
        id,
        release: Effect.andThen(
          activeStream.release(chatId, SETUP + id),
          activeStream.release(chatId, STOPPED + id)
        ),
        start: Effect.fn(function* start(data: ChatStreamInput) {
          const abortController = new AbortController()
          const { readable, writable } = new TransformStream<StepChunk>()
          // WARN: The stream registers before the pointer names it: an attach that reads the id must find it.
          const { stream } = yield* Effect.promise(() =>
            resumable.startStream(readable, {
              abortController,
              onFinish: () =>
                Effect.runPromise(activeStream.release(chatId, id)),
              streamId: id,
            })
          )
          if (
            !(yield* activeStream.swap(chatId, SETUP + id, id, STREAM_SECONDS))
          ) {
            yield* Effect.promise(() => writable.close())
            return null
          }
          const uiStream = yield* Effect.promise(() =>
            streamChatStep({
              ...data,
              abortSignal: abortController.signal,
              limits: CHAT_LIMITS.message,
              onEnd: data.onFinish,
              onError: (error) => {
                logProviderError(`chat stream ${id}`, error)
                return toProviderError(error)._tag === 'ProviderRefused'
                  ? 'None of your providers could answer. Their status is in Settings → Providers.'
                  : 'Something went wrong while generating the answer.'
              },
            })
          ).pipe(
            Effect.onError((cause) =>
              Effect.andThen(
                Effect.promise(() => writable.abort(Cause.squash(cause))),
                activeStream.release(chatId, id)
              )
            )
          )
          runInBackground(uiStream.pipeTo(writable).catch(() => null))
          return stream
        }),
        stopped: activeStream
          .get(chatId)
          .pipe(Effect.map((value) => value === STOPPED + id)),
      }
    }),
    isRunning: (chatId: string) => get(chatId).pipe(Effect.map(Boolean)),
    resume: Effect.fn(function* resume(chatId: string) {
      const streamId = yield* get(chatId).pipe(
        Effect.repeat({
          schedule: setupPoll,
          while: (value) => !!value && isPreparing(value),
        })
      )
      if (!streamId || isPreparing(streamId)) {
        return null
      }
      const active = yield* Effect.promise(() =>
        resumable.resumeStream({ streamId }).catch(() => null)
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
      yield* value.startsWith(SETUP)
        ? activeStream.swap(
            chatId,
            value,
            STOPPED + value.slice(SETUP.length),
            SETUP_SECONDS
          )
        : Effect.promise(() => resumable.stopStream({ streamId: value }))
    }),
  }
})

export class ChatStream extends Context.Service<
  ChatStream,
  Effect.Success<typeof make>
>()('ai/ChatStream') {
  static readonly layer = Layer.effect(this, make)
}
