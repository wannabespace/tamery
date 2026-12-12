import { beforeEach, expect, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import { LinkCommand, LinkPush } from '@tamery/api-contract/machines/schemas'
import { MachineRefused } from '@tamery/shared/errors/machine'
import { LINK_VERSION } from '@tamery/shared/machine-link'
import {
  Cause,
  Effect,
  Exit,
  Fiber,
  Layer,
  ManagedRuntime,
  PubSub,
  Queue,
  Schema,
  Stream,
} from 'effect'
import { TestClock } from 'effect/testing'

import { Publisher } from '~/platform/publisher'

import { MachineLinks } from './link'
import { Machines } from './machines'

const store = new Map<string, string>()
const redis = {
  eval: (
    script: string,
    { arguments: [value], keys: [key] }: { arguments: string[]; keys: string[] }
  ) => {
    if (key === undefined || store.get(key) !== value) {
      return Promise.resolve(0)
    }
    if (script.includes("'del'")) {
      store.delete(key)
    }
    return Promise.resolve(1)
  },
  get: (key: string) => Promise.resolve(store.get(key) ?? null),
  mGet: (keys: string[]) =>
    Promise.resolve(keys.map((key) => store.get(key) ?? null)),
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

const OWNER = 'owner'
const TEAMMATE = 'teammate'
const MACHINE = '0190a000-0000-7000-8000-000000000001'
const RELAY = '0190a000-0000-7000-8000-000000000002'
const KEY = 'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc='

const runtime = ManagedRuntime.make(
  MachineLinks.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(Publisher, publisher as never),
        Layer.succeed(Machines, {
          canRunOn: (userId: string) => Effect.succeed(userId === OWNER),
          getOwner: () => Effect.succeed({ id: OWNER, name: 'Owner' }),
          getTeammateRoles: ({ userId }: { userId: string }) =>
            Effect.succeed(userId === TEAMMATE ? [{ role: 'viewer' }] : []),
        } as never)
      )
    )
  )
)
const links = await runtime.runPromise(MachineLinks)

const request = {
  kind: 'call' as const,
  relayId: RELAY,
  sealed: 'sealed',
  session: KEY,
  v: LINK_VERSION,
}
const frame = (seq: number, end = false) => ({ data: `${seq}`, end, seq })

const linkMachine = Effect.gen(function* linkMachine() {
  const commands = yield* Queue.unbounded<typeof LinkCommand.Type>()
  yield* links.link(OWNER, { id: MACHINE, publicKey: KEY }).pipe(
    Stream.runForEach((command) => Queue.offer(commands, command)),
    Effect.forkScoped
  )
  const linked = yield* Queue.take(commands)
  if (linked.kind !== 'linked') {
    return yield* Effect.die('The link did not start with its id')
  }
  return { commands, linkId: linked.linkId }
})

const relayed = Effect.gen(function* relayed() {
  const link = yield* linkMachine
  const answer = yield* Effect.forkScoped(
    Stream.runCollect(links.relay(OWNER, MACHINE, request))
  )
  yield* Queue.take(link.commands)
  const push = (
    frames: ReturnType<typeof frame>[],
    overrides: Partial<{ linkId: string; refused: 'session' | null }> = {}
  ) =>
    links.push(OWNER, {
      frames,
      linkId: link.linkId,
      machineId: MACHINE,
      refused: null,
      relayId: RELAY,
      ...overrides,
    })
  return { answer, link, push }
})

const failureOf = (exit: Exit.Exit<unknown, unknown>) => {
  const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : null
  return error instanceof MachineRefused
    ? `MachineRefused:${error.reason}`
    : String(error)
}

beforeEach(() => {
  store.clear()
  hubs.clear()
})

test('a relay to a machine that is not linked fails as offline', async () => {
  const exit = await Effect.runPromiseExit(
    Stream.runCollect(links.relay(OWNER, MACHINE, request))
  )
  expect(failureOf(exit)).toContain('MachineOffline')
})

test('a relay reaches the linked machine and ends once every frame came', async () => {
  const frames = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        yield* push([frame(2, true), frame(0)])
        yield* push([frame(1)])
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([2, 0, 1])
})

test('a whole answer in one push passes in full, whatever its order', async () => {
  const frames = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        yield* push([frame(2, true), frame(0), frame(1)])
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([2, 0, 1])
})

test('a repeated frame neither ends the answer early nor reaches the browser twice', async () => {
  const frames = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        yield* push([frame(0), frame(0), frame(2, true)])
        yield* push([frame(1)])
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([0, 2, 1])
})

test('only the current link pushes, and only into a waiting relay', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        yield* push([frame(0, true)], {
          linkId: '0190a000-0000-7000-8000-000000000009',
        })
        yield* links.push('stranger', {
          frames: [frame(0, true)],
          linkId: '0190a000-0000-7000-8000-000000000009',
          machineId: MACHINE,
          refused: null,
          relayId: RELAY,
        })
        yield* TestClock.adjust('1 minute')
        return yield* Fiber.join(answer)
      }).pipe(Effect.provide(TestClock.layer()))
    )
  )
  expect(failureOf(exit)).toContain('MachineOffline')
})

test('a relay the machine stops answering fails instead of waiting forever', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        yield* push([frame(0)])
        yield* TestClock.adjust('1 minute')
        return yield* Fiber.join(answer)
      }).pipe(Effect.provide(TestClock.layer()))
    )
  )
  expect(failureOf(exit)).toContain('MachineOffline')
})

test('a relay stops past its size limit', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* relay() {
        const { answer, push } = yield* relayed
        const big = 'x'.repeat(1024 * 1024)
        for (let seq = 0; seq < 65; seq += 1) {
          yield* push([{ data: big, end: false, seq }])
        }
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(failureOf(exit)).toBe('MachineRefused:broken')
})

test('one account holds a bounded number of relays at once', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* relay() {
        yield* linkMachine
        for (let index = 10; index < 26; index += 1) {
          yield* Effect.forkScoped(
            Stream.runDrain(
              links.relay(OWNER, MACHINE, {
                ...request,
                relayId: `0190a000-0000-7000-8000-0000000001${index}`,
              })
            )
          )
        }
        yield* Effect.yieldNow
        return yield* Stream.runCollect(links.relay(OWNER, MACHINE, request))
      })
    )
  )
  expect(failureOf(exit)).toContain('TooManyRequests')
})

test('another account never reaches the machine', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.andThen(linkMachine, () =>
        Stream.runCollect(links.relay('stranger', MACHINE, request))
      )
    )
  )
  expect(failureOf(exit)).toContain('MachineOffline')
  expect(await Effect.runPromise(links.key('stranger', MACHINE))).toBeNull()
})

test('a machine of another account cannot link', async () => {
  const exit = await Effect.runPromiseExit(
    Stream.runCollect(links.link('stranger', { id: MACHINE, publicKey: KEY }))
  )
  expect(failureOf(exit)).toContain('NotFound')
})

test('a refusal fails the relay with its reason', async () => {
  const exit = await Effect.runPromiseExit(
    Effect.scoped(
      Effect.gen(function* refused() {
        const { answer, push } = yield* relayed
        yield* push([], { refused: 'session' })
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(failureOf(exit)).toBe('MachineRefused:session')
})

test('a relay left early cancels the request on the machine', async () => {
  const cancelled = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* leave() {
        const { answer, link } = yield* relayed
        yield* Fiber.interrupt(answer)
        return yield* Queue.take(link.commands)
      })
    )
  )
  expect(cancelled).toEqual({ kind: 'cancel', relayId: RELAY })
})

test('a newer link takes over and the displaced one ends instead of renewing', async () => {
  const ended = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* takeOver() {
        const commands = yield* Queue.unbounded<typeof LinkCommand.Type>()
        const first = yield* links
          .link(OWNER, { id: MACHINE, publicKey: KEY })
          .pipe(
            Stream.runForEach((command) => Queue.offer(commands, command)),
            Effect.forkScoped
          )
        yield* Queue.take(commands)
        const newer = yield* linkMachine
        yield* TestClock.adjust('20 seconds')
        yield* Fiber.join(first)
        const presence = store.get(`machine-link:${MACHINE}`) ?? ''
        return presence.includes(newer.linkId)
      }).pipe(Effect.provide(TestClock.layer()))
    )
  )
  expect(ended).toBe(true)
})

test('the link announces its key while it lives and forgets it after', async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.andThen(linkMachine, () =>
        Effect.map(links.key(OWNER, MACHINE), (key) =>
          expect(key).toEqual({
            ownerId: OWNER,
            ownerName: 'Owner',
            publicKey: KEY,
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
      Effect.gen(function* relayedToTeammate() {
        const link = yield* linkMachine
        expect((yield* links.key(TEAMMATE, MACHINE))?.publicKey).toBe(KEY)
        const answer = yield* Effect.forkScoped(
          Stream.runCollect(links.relay(TEAMMATE, MACHINE, request))
        )
        yield* Queue.take(link.commands)
        const push = (userId: string) =>
          links.push(userId, {
            frames: [frame(0, true)],
            linkId: link.linkId,
            machineId: MACHINE,
            refused: null,
            relayId: RELAY,
          })
        yield* push(TEAMMATE)
        yield* push(OWNER)
        return yield* Fiber.join(answer)
      })
    )
  )
  expect(frames.map(({ seq }) => seq)).toEqual([0])
})

test('a stranger neither learns the key nor reaches the machine', async () => {
  const exit = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* stranger() {
        yield* linkMachine
        expect(yield* links.key('stranger', MACHINE)).toBeNull()
        return yield* Effect.exit(
          Stream.runCollect(links.relay('stranger', MACHINE, request))
        )
      })
    )
  )
  expect(failureOf(exit)).toContain('MachineOffline')
})

test('what a later CLI or API adds decodes, so neither side drops the link over it', () => {
  const decodeCommand = Schema.decodeUnknownSync(LinkCommand)
  expect(decodeCommand({ kind: 'pause' })).toEqual({ kind: 'later' })
  expect(
    decodeCommand({
      kind: 'request',
      request: { kind: 'resume', relayId: RELAY },
    })
  ).toEqual({ kind: 'request', request: { kind: 'later', relayId: RELAY } })
  expect(
    Schema.decodeUnknownSync(LinkPush)({ frames: [], refused: 'overloaded' })
  ).toEqual({ frames: [], refused: 'broken' })
})
