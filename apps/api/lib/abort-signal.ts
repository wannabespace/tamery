import { Effect } from 'effect'

export const withAbortSignal = <A, E, R>(
  use: (signal: AbortSignal) => Effect.Effect<A, E, R>
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    (controller) => use(controller.signal),
    (controller) => Effect.sync(() => controller.abort())
  )
