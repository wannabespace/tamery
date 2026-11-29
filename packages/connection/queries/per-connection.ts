import { Duration, Effect, Exit, ScopedCache } from 'effect'
import type { Scope } from 'effect'

// WARN: A connection-keyed resource lives as long as its runtime, and a failed open is forgotten at once so the next call retries it.
export const perConnection = <A>(
  open: (connectionString: string) => Effect.Effect<A, Error, Scope.Scope>
) =>
  ScopedCache.makeWith({
    capacity: Number.POSITIVE_INFINITY,
    lookup: open,
    timeToLive: (exit) =>
      Exit.isSuccess(exit) ? Duration.infinity : Duration.zero,
  }).pipe(
    Effect.map(
      (pools) => (connectionString: string) =>
        ScopedCache.get(pools, connectionString)
    )
  )
