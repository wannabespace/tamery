import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect } from 'effect'

import type { DriverError } from '../errors/errors'
import { toDriverError } from '../errors/to-driver-error'

const causes = new WeakMap<DriverError, unknown>()

export const driverFailure = (dialect: Dialect, cause: unknown) => {
  const failure = toDriverError(dialect, cause)
  if (failure !== cause) {
    causes.set(failure, cause)
  }
  return failure
}

// WARN: The only way into a driver: every driver promise goes through here, so every driver failure is a typed `DriverError`.
export const driverCall = <A>(
  dialect: Dialect,
  call: (signal: AbortSignal) => A | PromiseLike<A>
) =>
  Effect.tryPromise({
    catch: (cause) => driverFailure(dialect, cause),
    try: (signal) => Promise.try(call, signal),
  })

// WARN: Promise callers reject with the driver's own error: `DriverError.message` is redacted, and the app's messages and diagnosis read the driver's text.
export const driverCause = (failure: DriverError) =>
  causes.get(failure) ?? failure
