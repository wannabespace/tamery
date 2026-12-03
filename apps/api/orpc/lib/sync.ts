import { dropKeepAlive } from '@tamery/shared/rpc'
import type { Cause, Context as EffectContext, Queue } from 'effect'
import { Effect, Stream } from 'effect'

import { authMiddleware, legacyCall, orpc } from '~/orpc'
import type { Context } from '~/orpc/context'
import { SyncPayload } from '~/rpc/schemas'

type Services =
  Context['effect/context'] extends EffectContext.Context<infer S> ? S : never

type Handler<I, O> = Effect.Effect<
  (input: I, options: typeof legacyCall) => O,
  never,
  Services
>

export const legacyStream = <A, E>(
  result:
    | Stream.Stream<A, E>
    | Effect.Effect<Queue.Dequeue<A, E | Cause.Done>, E>
) =>
  Stream.toAsyncIterableEffect(
    dropKeepAlive(
      Stream.isStream(result)
        ? result
        : Stream.unwrap(result.pipe(Effect.map(Stream.fromQueue)))
    )
  )

export const createSync = <A, E>(
  handler: Handler<typeof SyncPayload.Type, Effect.Effect<A, E>>
) =>
  orpc
    .use(authMiddleware)
    .input(SyncPayload)
    .effect(function* syncHandler({ input }) {
      const sync = yield* handler
      return yield* sync(input, legacyCall)
    })

export const createEventsEndpoint = <A, E>(
  handler: Handler<
    void,
    Stream.Stream<A, E> | Effect.Effect<Queue.Dequeue<A, E | Cause.Done>, E>
  >
) =>
  orpc.use(authMiddleware).effect(function* eventsHandler() {
    const events = yield* handler
    return yield* legacyStream(events(undefined, legacyCall))
  })
