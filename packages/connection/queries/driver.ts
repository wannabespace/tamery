import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import { toDriverError } from '../errors/to-driver-error'

// WARN(contract): The only way into a driver, so every driver failure is a typed `DriverError`.
export const driverCall = <A>(
  dialect: Dialect,
  call: (signal: AbortSignal) => PromiseLike<A>
) =>
  Effect.tryPromise({
    catch: (cause) => toDriverError(dialect, cause),
    try: call,
  })
