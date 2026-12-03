import { dropKeepAlive } from '@tamery/shared/rpc'
import type { Cause, Context as EffectContext, Queue } from 'effect'
import { Effect, Stream } from 'effect'

import { authMiddleware, legacyCall, orpc } from '~/orpc'
import type { Context } from '~/orpc/context'
import { toORPCError } from '~/orpc/errors'
import { SyncPayload } from '~/rpc/schemas'

type Services =
  Context['effect/context'] extends EffectContext.Context<infer S> ? S : never

type Handler<P, A> = Effect.Effect<
  (payload: P, options: typeof legacyCall) => A,
  never,
  Services
>

export const toLegacyStream = <A, E, R>(
  result:
    | Stream.Stream<A, E, R>
    | Effect.Effect<Queue.Dequeue<A, E | Cause.Done>, E, R>
) =>
  Stream.toAsyncIterableEffect(
    dropKeepAlive(
      Stream.isStream(result)
        ? result
        : Stream.unwrap(result.pipe(Effect.map(Stream.fromQueue)))
    ).pipe(Stream.mapError((error) => toORPCError(error) ?? error))
  )

export const createSync = <A, E>(
  handler: Handler<typeof SyncPayload.Type, Effect.Effect<A, E>>
) =>
  orpc
    .use(authMiddleware)
    .input(SyncPayload)
    .effect(function* syncHandler({ input }) {
      return yield* (yield* handler)(input, legacyCall)
    })

export const createEventsEndpoint = <A, E>(
  handler: Handler<
    void,
    Stream.Stream<A, E> | Effect.Effect<Queue.Dequeue<A, E | Cause.Done>, E>
  >
) =>
  orpc.use(authMiddleware).effect(function* eventsHandler() {
    return yield* toLegacyStream((yield* handler)(undefined, legacyCall))
  })
