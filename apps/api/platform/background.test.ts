import { expect, test } from 'bun:test'

import { runInBackground } from '@tamery/shared/utils/background'
import {
  Context,
  Deferred,
  Effect,
  Layer,
  Logger,
  ManagedRuntime,
} from 'effect'

import { BackgroundWork } from './background'

test('background work that fails is logged, never its error', async () => {
  const logged: unknown[] = []
  const runtime = ManagedRuntime.make(
    BackgroundWork.layer.pipe(
      Layer.provide(
        Logger.layer([Logger.make(({ message }) => logged.push(message))])
      )
    )
  )

  await runtime.runPromise(
    Effect.andThen(BackgroundWork, (background) =>
      background.fork(Effect.die(new TypeError('secret row')))
    )
  )
  await runtime.dispose()

  expect(logged).toEqual([['background work failed', { type: 'TypeError' }]])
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

test('background work never runs in the context of the request that forked it', async () => {
  const Request = Context.Reference<string | null>('test/Request', {
    defaultValue: () => null,
  })
  const runtime = ManagedRuntime.make(BackgroundWork.layer)
  const seen = await runtime.runPromise(
    Effect.gen(function* start() {
      const background = yield* BackgroundWork
      const done = yield* Deferred.make<string | null>()
      yield* background
        .fork(Effect.andThen(Request, (value) => Deferred.succeed(done, value)))
        .pipe(Effect.provideService(Request, 'a request'))
      return yield* Deferred.await(done)
    })
  )
  await runtime.dispose()

  expect(seen).toBeNull()
})

test('disposing the runtime loses no work registered while it drains', async () => {
  const runtime = ManagedRuntime.make(BackgroundWork.layer)
  const finished = await runtime.runPromise(
    Effect.gen(function* start() {
      const background = yield* BackgroundWork
      const ended = yield* Deferred.make<string>()
      const forkLater = Effect.sync(() => {
        runInBackground(
          Bun.sleep(20).then(() =>
            Effect.runPromise(
              background.fork(
                Effect.andThen(
                  Effect.sleep(20),
                  Deferred.succeed(ended, 'finished')
                )
              )
            )
          )
        )
      })
      yield* background.fork(Effect.andThen(Effect.sleep(20), forkLater))
      return ended
    })
  )

  await runtime.dispose()

  expect(Deferred.isDoneUnsafe(finished)).toBe(true)
})

test('finished work outlives its interrupted caller and is drained on dispose', async () => {
  const runtime = ManagedRuntime.make(BackgroundWork.layer)
  let finished = false
  const controller = new AbortController()
  const call = runtime.runPromise(
    Effect.andThen(BackgroundWork, (background) =>
      background.finish(
        Effect.sleep(20).pipe(
          Effect.andThen(
            Effect.sync(() => {
              finished = true
            })
          )
        )
      )
    ),
    { signal: controller.signal }
  )
  controller.abort()

  await expect(call).rejects.toBeDefined()
  expect(finished).toBe(false)
  await runtime.dispose()
  expect(finished).toBe(true)
})
