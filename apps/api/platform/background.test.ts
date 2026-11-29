import { expect, spyOn, test } from 'bun:test'

import { Deferred, Effect, ManagedRuntime } from 'effect'

import { BackgroundWork } from './background'

test('background work that fails is logged, never its error', async () => {
  const log = spyOn(console, 'error').mockImplementation(() => {})
  const runtime = ManagedRuntime.make(BackgroundWork.layer)

  await runtime.runPromise(
    Effect.andThen(BackgroundWork, (background) =>
      background.fork(Effect.die(new TypeError('secret row')))
    )
  )
  await runtime.dispose()

  expect(log).toHaveBeenCalledWith('background work failed', {
    type: 'TypeError',
  })
  log.mockRestore()
})

test('disposing the runtime waits for work still running', async () => {
  const runtime = ManagedRuntime.make(BackgroundWork.layer)
  const finished = await runtime.runPromise(
    Effect.gen(function* start() {
      const background = yield* BackgroundWork
      const done = yield* Deferred.make<string>()
      yield* background.fork(
        Effect.andThen(Effect.sleep(20), Deferred.succeed(done, 'finished'))
      )
      return done
    })
  )

  await runtime.dispose()

  expect(Deferred.isDoneUnsafe(finished)).toBe(true)
})
