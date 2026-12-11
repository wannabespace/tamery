import { beforeEach, expect, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import type { LinkCommand } from '@tamery/api-contract/machines/schemas'
import {
  Effect,
  Exit,
  Fiber,
  Layer,
  ManagedRuntime,
  PubSub,
  Queue,
  Stream,
} from 'effect'

import { Publisher } from '~/platform/publisher'

import { MachineLinks } from './link'
import { Machines } from './machines'

const store = new Map<string, string>()
const redis = {
  eval: (
    _script: string,
    { arguments: [value], keys: [key] }: { arguments: string[]; keys: string[] }
  ) => {
    if (key !== undefined && store.get(key) === value) {
      store.delete(key)
    }
    return Promise.resolve(0)
  },
  get: (key: string) => Promise.resolve(store.get(key) ?? null),
  set: (key: string, value: string) => {
    store.set(key, value)
    return Promise.resolve('OK')
  },
}

const hubs = new Map<string, PubSub.PubSub<{ key: string; value: unknown }>>()
const hub = (channel: string) => {
  const found = hubs.get(channel)
  if (found) {
    return found
  }
  const created = Effect.runSync(
    PubSub.unbounded<{ key: string; value: unknown }>()
  )
  hubs.set(channel, created)
  return created
}
const publisher = (channel: string) => ({
  listen: (key: string) =>
    Effect.map(PubSub.subscribe(hub(channel)), (subscription) =>
      Stream.fromSubscription(subscription).pipe(
        Stream.filter((envelope) => envelope.key === key),
        Stream.map(({ value }) => value)
      )
    ),
  publish: (key: string, value: unknown) =>
    PubSub.publish(hub(channel), { key, value }).pipe(Effect.asVoid),
})

const runtime = ManagedRuntime.make(
  MachineLinks.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(Publisher, publisher as never),
        Layer.succeed(Machines, {
          canRunOn: (userId: string) => Effect.succeed(userId === OWNER),
          getOwner: () => Effect.succeed({ id: OWNER, name: 'Owner' }),
          getTeammateRole: ({ userId }: { userId: string }) =>
            Effect.succeed(userId === TEAMMATE ? 'viewer' : null),
        } as never)
      )
    )
  )
)
const links = await runtime.runPromise(MachineLinks)

const OWNER = 'owner'
const TEAMMATE = 'teammate'
const MACHINE = '0190a000-0000-7000-8000-000000000001'
const RELAY = '0190a000-0000-7000-8000-000000000002'
const request = { ephemeralKey: 'key', relayId: RELAY, sealed: 'sealed' }
const frame = (seq: number, end = false) => ({ data: `${seq}`, end, seq })

const linkMachine = Effect.gen(function* linkMachine() {
  const commands = yield* Queue.unbounded<typeof LinkCommand.Type>()
  yield* links.link(OWNER, { id: MACHINE, publicKey: 'public' }).pipe(
    Stream.runForEach((command) => Queue.offer(commands, command)),
    Effect.forkScoped
  )
  yield* Effect.repeat(
    Effect.sync(() => store.size),
    {
      until: (size) => size > 0,
    }
  )
  return commands
})

beforeEach(() => {
  store.clear()
  hubs.clear()
})

test('a relay to a machine that is not linked fails as offline', async () => {
  const exit = await Effect.runPromiseExit(
    Stream.runCollect(links.relay(OWNER, MACHINE, request))
  )
  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('MachineOffline')
})

test('a relay reaches the linked machine and ends once every frame came', async () => {
  const frames = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* relayed() {
        const commands = yield* linkMachine
        const answer = yield* Effect.forkScoped(
          Stream.runCollect(links.relay(OWNER, MACHINE, request))
        )
        expect(yield* Queue.take(commands)).toEqual({
          kind: 'request',
          request,
        })
        yield* links.push(OWNER, RELAY, {
          frames: [frame(2, true), frame(0)],
          refused: false,
        })
        yield* links.push(OWNER, RELAY, { frames: [frame(1)], refused: false })
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([2, 0, 1])
})

test('another account never reaches the machine', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.andThen(linkMachine, () =>
        Stream.runCollect(links.relay('stranger', MACHINE, request))
      )
    )
  )
  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('MachineOffline')
  expect(await Effect.runPromise(links.key('stranger', MACHINE))).toBeNull()
})

test('a machine of another account cannot link', async () => {
  const exit = await Effect.runPromiseExit(
    Stream.runCollect(links.link('stranger', { id: MACHINE, publicKey: 'x' }))
  )
  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('NotFound')
})

test('a refusal fails the relay', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* refused() {
        const commands = yield* linkMachine
        const answer = yield* Effect.forkScoped(
          Stream.runCollect(links.relay(OWNER, MACHINE, request))
        )
        yield* Queue.take(commands)
        yield* links.push(OWNER, RELAY, { frames: [], refused: true })
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('MachineRefused')
})

test('a relay left early cancels the request on the machine', async () => {
  const cancelled = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* leave() {
        const commands = yield* linkMachine
        const answer = yield* Effect.forkScoped(
          Stream.runCollect(links.relay(OWNER, MACHINE, request))
        )
        yield* Queue.take(commands)
        yield* Fiber.interrupt(answer)
        return yield* Queue.take(commands)
      })
    )
  )
  expect(cancelled).toEqual({ kind: 'cancel', relayId: RELAY })
})

test('the link announces its key while it lives and forgets it after', async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.andThen(linkMachine, () =>
        Effect.map(links.key(OWNER, MACHINE), (key) =>
          expect(key).toEqual({
            ownerId: OWNER,
            ownerName: 'Owner',
            publicKey: 'public',
          })
        )
      )
    )
  )
  expect(await Effect.runPromise(links.key(OWNER, MACHINE))).toEqual({
    ownerId: OWNER,
    ownerName: 'Owner',
    publicKey: null,
  })
})

test('a teammate reaches the machine, and its answer comes from the owner', async () => {
  const frames = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* relayed() {
        const commands = yield* linkMachine
        expect((yield* links.key(TEAMMATE, MACHINE))?.publicKey).toBe('public')
        const answer = yield* Effect.forkScoped(
          Stream.runCollect(links.relay(TEAMMATE, MACHINE, request))
        )
        yield* Queue.take(commands)
        yield* links.push(TEAMMATE, RELAY, { frames: [], refused: true })
        yield* links.push(OWNER, RELAY, {
          frames: [frame(0, true)],
          refused: false,
        })
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([0])
})
