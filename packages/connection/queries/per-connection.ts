import { Duration, Effect, RcMap } from 'effect'
import type { Scope } from 'effect'

// WARN: A connection-keyed resource lives as long as its runtime; `RcMap` keeps a failed lookup, so a failed open is invalidated and the next call retries it.
export const perConnection = <A, E>(
  open: (connectionString: string) => Effect.Effect<A, E, Scope.Scope>
) =>
  RcMap.make({ idleTimeToLive: Duration.infinity, lookup: open }).pipe(
    Effect.map(
      (resources) => (connectionString: string) =>
        RcMap.get(resources, connectionString).pipe(
          Effect.tapError(() => RcMap.invalidate(resources, connectionString))
        )
    )
  )
