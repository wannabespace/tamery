import { Duration, Effect, RcMap } from 'effect'
import type { Scope } from 'effect'

// WARN: `RcMap` keeps a failed lookup and its scope, so the lookup drops its own entry. `RcMap.invalidate` drops whatever entry holds the key and `onError` also fires on interruption: this is safe only while `idleTimeToLive` is infinite and the drop runs before any caller sees the failure. Detached: closing the entry interrupts the lookup fiber.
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
