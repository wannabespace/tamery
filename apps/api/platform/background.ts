import { drainBackground } from '@tamery/shared/utils/background'
import { Cause, Context, Effect, Fiber, FiberSet, Layer } from 'effect'

const make = Effect.gen(function* makeBackgroundWork() {
  const work = yield* FiberSet.make()
  // WARN(race): Drains until neither kind starts more: fibers start promise work and promises fork fibers, so one pass of each loses late work.
  yield* Effect.addFinalizer(() =>
    FiberSet.awaitEmpty(work).pipe(
      Effect.andThen(Effect.promise(drainBackground)),
      Effect.repeat({ while: (settled) => settled.length > 0 })
    )
  )
  // WARN(race): Forks with this layer's context, never the caller's: work outliving a request must not join its transaction or scope.
  const run = yield* FiberSet.runtime(work)()

  return {
    fork: (effect: Effect.Effect<unknown, unknown>) =>
      Effect.sync(() => {
        run(
          effect.pipe(
            Effect.catchCause((cause) => {
              const error = Cause.squash(cause)
              // WARN(security): Never the error itself: a provider's error can carry chat text and database content.
              return Effect.logError('background work failed', {
                type: error instanceof Error ? error.name : typeof error,
              })
            })
          )
        )
      }),
    // WARN(contract): Runs in the caller's context: never call it inside a transaction, which a disconnect ends while the work goes on.
    finish: <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      FiberSet.run(work, effect).pipe(Effect.andThen(Fiber.join)),
  }
})

export class BackgroundWork extends Context.Service<
  BackgroundWork,
  Effect.Success<typeof make>
>()('platform/BackgroundWork') {
  static readonly layer = Layer.effect(this, make)
}
