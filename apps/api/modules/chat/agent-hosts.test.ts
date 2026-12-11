import { expect, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import type { AgentHostCommand } from '@tamery/api-contract/chat/schemas'
import { Effect, Fiber, Layer, ManagedRuntime, PubSub, Stream } from 'effect'

import { Publisher } from '~/platform/publisher'

import type { AgentPush } from './agent-hosts'
import { AgentHosts } from './agent-hosts'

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

const runtime = ManagedRuntime.make(
  AgentHosts.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(Publisher, publisher as never)
      )
    )
  )
)
const hosts = await runtime.runPromise(AgentHosts)

const OWNER = 'owner'
const AGENT = '0190a000-0000-7000-8000-000000000001'
const CHAT = '0190a000-0000-7000-8000-000000000002'
const TURN = '0190a000-0000-7000-8000-000000000003'

const turn = {
  agentId: AGENT,
  chatId: CHAT,
  fresh: false,
  history: null,
  text: 'Hi',
  turnId: TURN,
}

const push = (seq: number, answer: AgentPush['answer'] = null): AgentPush => ({
  answer,
  chunks: [{ delta: `${seq}`, id: 'text-1', type: 'text-delta' }],
  seq,
})

const startHost = async (userId = OWNER) => {
  const commands: (typeof AgentHostCommand.Type)[] = []
  const fiber = runtime.runFork(
    hosts
      .host(userId, [AGENT])
      .pipe(
        Stream.runForEach((command) =>
          Effect.sync(() => commands.push(command))
        )
      )
  )
  await Bun.sleep(5)
  return { commands, fiber }
}

test('only the account that hosts an agent sees it online and reaches it', async () => {
  const { fiber } = await startHost()
  expect(await runtime.runPromise(hosts.online(OWNER, [AGENT]))).toEqual([
    AGENT,
  ])
  expect(await runtime.runPromise(hosts.online('other', [AGENT]))).toEqual([])
  expect(await runtime.runPromise(hosts.relay('other', turn))).toBeNull()
  await runtime.runPromise(Fiber.interrupt(fiber))
  expect(await runtime.runPromise(hosts.online(OWNER, [AGENT]))).toEqual([])
  expect(await runtime.runPromise(hosts.relay(OWNER, turn))).toBeNull()
})

test('a relayed turn reaches only the newest host and reads pushes in order up to the answer', async () => {
  const older = await startHost()
  const newer = await startHost()
  const relayed = await runtime.runPromise(hosts.relay(OWNER, turn))
  if (!relayed) {
    throw new Error('no host')
  }
  const read = runtime.runFork(Stream.runCollect(relayed))
  await Bun.sleep(5)
  expect(older.commands).toEqual([])
  expect(newer.commands).toEqual([{ ...turn, kind: 'turn' }])
  await runtime.runPromise(
    Effect.forEach(
      [push(1), push(2, { kind: 'answered', report: {} }), push(0)],
      (pushed) => hosts.push(OWNER, TURN, pushed),
      { discard: true }
    )
  )
  const pushes = await runtime.runPromise(Fiber.join(read))
  expect(pushes.map(({ seq }) => seq)).toEqual([0, 1, 2])
  expect(newer.commands).toHaveLength(1)
  await runtime.runPromise(
    Effect.all([Fiber.interrupt(older.fiber), Fiber.interrupt(newer.fiber)])
  )
})

test('leaving a turn before its answer stops it on the computer, and answers reach every host', async () => {
  const { commands, fiber } = await startHost()
  const relayed = await runtime.runPromise(hosts.relay(OWNER, turn))
  if (!relayed) {
    throw new Error('no host')
  }
  const read = runtime.runFork(Stream.runDrain(relayed))
  await Bun.sleep(5)
  await runtime.runPromise(Fiber.interrupt(read))
  await runtime.runPromise(hosts.answer(OWNER, { approved: true, id: TURN }))
  await Bun.sleep(5)
  expect(commands.map(({ kind }) => kind)).toEqual(['turn', 'stop', 'answer'])
  await runtime.runPromise(Fiber.interrupt(fiber))
})
