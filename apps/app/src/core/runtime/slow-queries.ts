import { Duration, Effect } from 'effect'
import { createStore } from 'seitu'

const SLOW_QUERY_TIMEOUT = Duration.seconds(10)

export const slowQueries = createStore<Record<string, number[]>>({})

export const watchForSlowQuery = (resourceId: string) =>
  Effect.gen(function* watchSlowQuery() {
    const startedAt = Date.now()
    yield* Effect.addFinalizer(() =>
      Effect.sync(() =>
        slowQueries.set((state) => {
          const { [resourceId]: pending = [], ...remaining } = state
          const rest = pending.filter((time) => time !== startedAt)

          return rest.length > 0
            ? { ...remaining, [resourceId]: rest }
            : remaining
        })
      )
    )
    yield* Effect.forkScoped(
      Effect.sleep(SLOW_QUERY_TIMEOUT).pipe(
        Effect.andThen(
          Effect.sync(() =>
            slowQueries.set((state) => ({
              ...state,
              [resourceId]: [...(state[resourceId] ?? []), startedAt],
            }))
          )
        )
      )
    )
  })
