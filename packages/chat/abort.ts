import { toError } from '@tamery/shared/utils'
import { Cause, Effect } from 'effect'

import { STOPPED } from './errors'

export const whenAborted = (signal: AbortSignal) =>
  Effect.callback<undefined>((resume) => {
    const stop = () => resume(Effect.succeed(undefined))
    if (signal.aborted) {
      return stop()
    }
    signal.addEventListener('abort', stop, { once: true })
    return Effect.sync(() => signal.removeEventListener('abort', stop))
  })

// WARN(engine): Interrupts, never fails: a run stopped this way shows the same error as one `runPromise` stopped through its signal.
export const untilAborted = (signal: AbortSignal) =>
  Effect.andThen(whenAborted(signal), Effect.interrupt)

export const failureMessage = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause)
    ? STOPPED
    : toError(Cause.squash(cause)).message
