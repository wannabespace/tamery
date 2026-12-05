import { expect, test } from 'bun:test'
import { EventEmitter } from 'node:events'

import { Effect, Fiber, Stream } from 'effect'

import { messages } from './messages'

test('messages keeps a message sent right after the fork and stops listening when interrupted', async () => {
  // oxlint-disable-next-line unicorn/prefer-event-target -- Electron's UtilityProcess and ParentPort are Node EventEmitters.
  const source = new EventEmitter()
  const received = await Effect.runPromise(
    Effect.gen(function* collect() {
      const fiber = yield* messages<number>(source).pipe(
        Stream.take(3),
        Stream.runCollect,
        Effect.forkChild({ startImmediately: true })
      )
      source.emit('message', 1)
      source.emit('message', 2)
      source.emit('message', 3)
      return yield* Fiber.join(fiber)
    })
  )
  expect(received).toEqual([1, 2, 3])
  expect(source.listenerCount('message')).toBe(0)

  await Effect.runPromise(
    Effect.gen(function* interrupt() {
      const fiber = yield* messages(source).pipe(
        Stream.runDrain,
        Effect.forkChild({ startImmediately: true })
      )
      expect(source.listenerCount('message')).toBe(1)
      yield* Fiber.interrupt(fiber)
    })
  )
  expect(source.listenerCount('message')).toBe(0)
})
