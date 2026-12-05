import { Effect, Scope } from 'effect'

export const withAbortSignal = <A, E, R>(
  use: (signal: AbortSignal) => Effect.Effect<A, E, R>
) =>
  Effect.scopedWith((scope) =>
    Effect.andThen(Scope.provide(Effect.abortSignal, scope), use)
  )
