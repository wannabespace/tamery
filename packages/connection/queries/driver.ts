import type { Dialect } from '@tamery/shared/enums/connection-type'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

// WARN: The only way into a driver: every driver promise goes through here, so a driver failure has one shape per dialect.
export const driverCall = <A>(
  _dialect: Dialect,
  call: (signal: AbortSignal) => A | PromiseLike<A>
) =>
  Effect.tryPromise({
    catch: toError,
    try: (signal) => Promise.try(call, signal),
  })
