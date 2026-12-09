import { Effect, Layer } from 'effect'
import { AppState } from 'react-native'

import { Engine } from './engine'

// WARN(engine): Only `background` costs the sockets; `inactive` (Control Center, a call banner) keeps them.
export const resetOnForeground = Layer.effectDiscard(
  Effect.gen(function* watchAppState() {
    const engine = yield* Engine
    const run = Effect.runForkWith(yield* Effect.context<never>())
    let previous = AppState.currentState
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        AppState.addEventListener('change', (next) => {
          if (previous === 'background' && next === 'active') {
            run(engine.reset)
          }
          previous = next
        })
      ),
      (subscription) => Effect.sync(() => subscription.remove())
    )
  })
)
