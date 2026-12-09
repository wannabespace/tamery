import { toError } from '@tamery/shared/utils'
import { Cause, Effect } from 'effect'

import { STOPPED } from '~/core/agent/errors'

// WARN(engine): Interrupts, never fails: a run stopped this way shows the same error as one `runPromise` stopped through its signal.
export const untilAborted = (signal: AbortSignal) =>
  Effect.callback<never>((resume) => {
    const stop = () => resume(Effect.interrupt)
    if (signal.aborted) {
      return stop()
    }
    signal.addEventListener('abort', stop, { once: true })
    return Effect.sync(() => signal.removeEventListener('abort', stop))
  })

export const failureMessage = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause)
    ? STOPPED
    : toError(Cause.squash(cause)).message
