import { Duration, Effect, RcMap } from 'effect'
import type { Scope } from 'effect'

// WARN(race): `RcMap` keeps a failed lookup, so it drops its own entry, detached and before any caller sees the failure; safe only while `idleTimeToLive` is infinite.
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
