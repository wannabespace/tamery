import { Effect } from 'effect'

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
