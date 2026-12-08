import { Context, Effect, FiberMap, Layer } from 'effect'

const make = Effect.gen(function* makeRunnerRuns() {
  return {
    runs: yield* FiberMap.make<string>(),
    watchers: yield* FiberMap.make<string>(),
  }
})

export class RunnerRuns extends Context.Service<
  RunnerRuns,
  Effect.Success<typeof make>
>()('runner/RunnerRuns') {
  static readonly layer = Layer.effect(this, make)
}
