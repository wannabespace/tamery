import process from 'node:process'

import { Effect } from 'effect'
import type { ManagedRuntime } from 'effect'

// WARN(engine): Cloud Run kills an instance 10s after SIGTERM, so disposal (pools, span export) gets 8s.
export const disposeOnSigterm = <R, E>(
  runtime: ManagedRuntime.ManagedRuntime<R, E>
) =>
  process.once('SIGTERM', () =>
    Effect.runFork(
      runtime.disposeEffect.pipe(
        Effect.timeoutOption('8 seconds'),
        Effect.andThen(Effect.sync(() => process.exit(0)))
      )
    )
  )
