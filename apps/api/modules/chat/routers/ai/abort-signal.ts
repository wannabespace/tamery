import { Effect } from 'effect'

export const withAbortSignal = <A, E, R>(
  use: (signal: AbortSignal) => Effect.Effect<A, E, R>
) =>
  Effect.suspend(() => {
    const controller = new AbortController()
    return use(controller.signal).pipe(
      Effect.onInterrupt(() => Effect.sync(() => controller.abort()))
    )
  })
