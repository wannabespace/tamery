import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import { toDriverError } from '../errors/to-driver-error'

// WARN: The only way into a driver: every driver promise goes through here, so every driver failure is a typed `DriverError`.
export const driverCall = <A>(
  dialect: Dialect,
  call: (signal: AbortSignal) => PromiseLike<A>
) =>
  Effect.tryPromise({
    catch: (cause) => toDriverError(dialect, cause),
    try: call,
  })
