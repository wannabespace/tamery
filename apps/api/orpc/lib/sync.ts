import { dropKeepAlive } from '@tamery/shared/rpc'
import type { Context as EffectContext, Effect } from 'effect'
import { Stream } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import type { Context } from '~/orpc/context'
import type { Db } from '~/platform/db'
import type { CurrentSession } from '~/rpc/context'
import { SyncPayload } from '~/rpc/schemas'

type Services =
  | CurrentSession
  | (Context['effect/context'] extends EffectContext.Context<infer S>
      ? S
      : never)

export const createSync = <A>(
  handler: (
    input: typeof SyncPayload.Type
  ) => Effect.Effect<A, never, CurrentSession | Db>
) =>
  orpc
    .use(authMiddleware)
    .input(SyncPayload)
    .effect(function* syncHandler({ input }) {
      return yield* handler(input)
    })

export const createEventsEndpoint = <A>(
  handler: () => Stream.Stream<A, never, Services>
) =>
  orpc.use(authMiddleware).effect(function* eventsHandler() {
    return yield* Stream.toAsyncIterableEffect(dropKeepAlive(handler()))
  })
