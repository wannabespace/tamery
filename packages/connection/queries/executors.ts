import { Effect, Layer, ManagedRuntime, Redacted } from 'effect'

import { handleQueryError } from '.'
import { Executors } from '../dialects'
import { PostgresPools } from '../dialects/postgres/pools'
import type { DriverError } from '../errors/errors'
import { RunningQueries } from './cancellation'
import { Transactions } from './transactions'

export const queryLayer = Executors.layer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      RunningQueries.layer,
      Transactions.layer,
      PostgresPools.layer
    )
  )
)

export type QueryServices = Layer.Success<typeof queryLayer>

// WARN(contract): One per process: a cancel and a transaction call find their query and transaction only in the runtime that started them.
export const queryRuntime = ManagedRuntime.make(queryLayer)

// WARN(contract): Promise callers reject with the driver's own error: `DriverError.message` is redacted, and the app's messages and diagnosis read the driver's text.
export const runQuery = <A, R>(
  runtime: ManagedRuntime.ManagedRuntime<R, never>,
  effect: Effect.Effect<A, DriverError, R>
) =>
  handleQueryError(() =>
    runtime.runPromise(
      effect.pipe(Effect.mapError((failure) => Redacted.value(failure.cause)))
    )
  )()
