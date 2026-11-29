import { Cause, Context, Effect, FiberSet, Layer } from 'effect'

const make = Effect.gen(function* makeBackgroundWork() {
  const work = yield* FiberSet.make()
  yield* Effect.addFinalizer(() => FiberSet.awaitEmpty(work))

  return {
    fork: (effect: Effect.Effect<unknown, unknown>) =>
      FiberSet.run(
        work,
        effect.pipe(
          Effect.catchCause((cause) =>
            Effect.sync(() => {
              const error = Cause.squash(cause)
              // WARN: Never the error itself: a provider's error can carry chat text and database content.
              console.error('background work failed', {
                type: error instanceof Error ? error.name : typeof error,
              })
            })
          )
        )
      ).pipe(Effect.asVoid),
  }
})

export class BackgroundWork extends Context.Service<
  BackgroundWork,
  Effect.Success<typeof make>
>()('platform/BackgroundWork') {
  static readonly layer = Layer.effect(this, make)
}
