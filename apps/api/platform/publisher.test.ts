import { expect, test } from 'bun:test'

import {
  Deferred,
  Effect,
  Fiber,
  Layer,
  ManagedRuntime,
  Schema,
  Stream,
} from 'effect'
import { Redis } from 'effect/persistence'

import { Publisher } from './publisher'

const fakeRedis = () => {
  const listeners = new Set<(message: Redis.RedisMessage) => void>()
  const drops: Deferred.Deferred<never, Redis.RedisError>[] = []
  const layer = Layer.effect(
    Redis.Redis,
    Redis.make({
      connect: Effect.die('unused'),
      send: () => Effect.die('unused'),
      subscribe: (_channel, onMessage) =>
        Effect.gen(function* subscribe() {
          const dropped = yield* Deferred.make<never, Redis.RedisError>()
          listeners.add(onMessage)
          drops.push(dropped)
          yield* Effect.addFinalizer(() =>
            Effect.sync(() => listeners.delete(onMessage))
          )
          return Deferred.await(dropped)
        }),
    })
  )
  const deliver = (key: string, value: string) =>
    Effect.sync(() => {
      for (const listener of listeners) {
        listener({ channel: 'test', message: JSON.stringify({ key, value }) })
      }
    })
  const drop = Effect.suspend(() =>
    Effect.all(
      drops.map((dropped) =>
        Deferred.fail(
          dropped,
          new Redis.RedisError({ cause: new Error('connection lost') })
        )
      )
    )
  )
  return { deliver, drop, drops, layer }
}

const settle = Effect.sleep('50 millis')

const run = <A, E>(
  redis: ReturnType<typeof fakeRedis>,
  program: Effect.Effect<A, E, Publisher>
) => {
  const runtime = ManagedRuntime.make(
    Publisher.layer.pipe(Layer.provide(redis.layer))
  )
  return runtime.runPromise(program).finally(() => runtime.dispose())
}

test('a dropped Redis subscription ends its streams and the next subscribe reconnects', async () => {
  const redis = fakeRedis()
  const received = await run(
    redis,
    Effect.gen(function* dropped() {
      const channel = yield* Publisher.channel('test', Schema.String)
      const first = yield* Stream.runCollect(channel.subscribe('a')).pipe(
        Effect.forkChild
      )
      yield* settle
      yield* redis.deliver('a', 'before')
      yield* settle
      yield* redis.drop
      const before = yield* Fiber.join(first)
      yield* settle

      const second = yield* channel
        .subscribe('a')
        .pipe(Stream.take(1), Stream.runCollect, Effect.forkChild)
      yield* settle
      yield* redis.deliver('a', 'after')
      return [...before, ...(yield* Fiber.join(second))]
    })
  )

  expect(received).toEqual(['before', 'after'])
  expect(redis.drops).toHaveLength(2)
})

test('events for other keys never push out a slow subscriber own events', async () => {
  const redis = fakeRedis()
  const received = await run(
    redis,
    Effect.gen(function* flooded() {
      const channel = yield* Publisher.channel('test', Schema.String)
      const reading = yield* Deferred.make<boolean>()
      const fiber = yield* channel.subscribe('mine').pipe(
        Stream.mapEffect((value) => Effect.as(Deferred.await(reading), value)),
        Stream.take(2),
        Stream.runCollect,
        Effect.forkChild
      )
      yield* settle
      yield* redis.deliver('mine', 'first')
      yield* settle
      yield* redis.deliver('mine', 'kept')
      for (let index = 0; index < 2000; index += 1) {
        yield* redis.deliver('other', String(index))
      }
      yield* settle
      yield* Deferred.succeed(reading, true)
      return [...(yield* Fiber.join(fiber))]
    })
  )

  expect(received).toEqual(['first', 'kept'])
})
