import { Duration, Effect, RcMap } from 'effect'
import type { Scope } from 'effect'

// WARN: A connection-keyed resource lives as long as its runtime; `RcMap` keeps a failed lookup and its scope, so a failed open drops its entry itself (no caller may be left to do it) and the next call retries it. Detached: closing the entry interrupts the lookup fiber.
export const perConnection = <A, E>(
  open: (connectionString: string) => Effect.Effect<A, E, Scope.Scope>
) =>
  Effect.gen(function* makePerConnection() {
    const resources: RcMap.RcMap<string, A, E> = yield* RcMap.make({
      idleTimeToLive: Duration.infinity,
      lookup: (connectionString: string) =>
        open(connectionString).pipe(
          Effect.onError(() =>
            Effect.forkDetach(RcMap.invalidate(resources, connectionString), {
              startImmediately: true,
            })
          )
        ),
    })
    return (connectionString: string) => RcMap.get(resources, connectionString)
  })
