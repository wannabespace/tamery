import { expect, test } from 'bun:test'

import { Deferred, Effect, Exit, Fiber } from 'effect'

import { perConnection } from './per-connection'

test('an open that died is retried on the next call', async () => {
  let opens = 0
  const results = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* openTwice() {
        const get = yield* perConnection(() =>
          Effect.suspend(() => {
            opens += 1
            return opens === 1
              ? Effect.die('unreadable')
              : Effect.succeed(opens)
          })
        )
        const first = yield* Effect.exit(Effect.scoped(get('x')))
        const second = yield* Effect.scoped(get('x'))
        return { first: Exit.isFailure(first), second }
      })
    )
  )

  expect(results).toEqual({ first: true, second: 2 })
})

test('an open that fails after its caller left still closes what it opened', async () => {
  const closedBeforeShutdown = Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* failAfterCallerLeft() {
        const started = yield* Deferred.make<null>()
        const connected = yield* Deferred.make<null, string>()
        const listenerClosed = yield* Deferred.make<null>()
        const get = yield* perConnection(() =>
          Effect.gen(function* openListener() {
            yield* Effect.addFinalizer(() =>
              Deferred.succeed(listenerClosed, null)
            )
            yield* Deferred.succeed(started, null)
            return yield* Deferred.await(connected)
          })
        )
        const caller = yield* Effect.forkChild(Effect.scoped(get('x')))
        yield* Deferred.await(started)
        yield* Fiber.interrupt(caller)
        yield* Deferred.fail(connected, 'refused')
        return yield* Deferred.await(listenerClosed).pipe(
          Effect.timeout('1 second')
        )
      })
    )
  )

  await expect(closedBeforeShutdown).resolves.toBeNull()
})
