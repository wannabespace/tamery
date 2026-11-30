import { beforeEach, expect, mock, test } from 'bun:test'
import { setTimeout as sleep } from 'node:timers/promises'

const store = new Map<string, string>()
const expiries = new Map<string, number>()
const client = {
  connect: () => Promise.resolve(),
  del: (key: string) => Promise.resolve(Number(store.delete(key))),
  duplicate: () => client,
  eval: (
    _script: string,
    { arguments: args, keys }: { arguments: string[]; keys: string[] }
  ) => {
    const [key = ''] = keys
    const [expected, next] = args
    if (store.get(key) !== expected) {
      return Promise.resolve(0)
    }
    store.set(key, next ?? '')
    return Promise.resolve(1)
  },
  get: (key: string) => Promise.resolve(store.get(key) ?? null),
  on: () => client,
  set: (
    key: string,
    value: string,
    options?: { condition?: 'NX'; expiration?: { value: number } }
  ) => {
    if (options?.condition === 'NX' && store.has(key)) {
      return Promise.resolve(null)
    }
    store.set(key, value)
    expiries.set(key, options?.expiration?.value ?? 0)
    return Promise.resolve('OK')
  },
}
mock.module('redis', () => ({ createClient: () => client }))
mock.module('../env', () => ({ env: { REDIS_URL: 'redis://test' } }))

const registered = new Set<string>()
mock.module('ai-resumable-stream/adapters/redis', () => ({
  createRedisAdapter: () => ({}),
}))
mock.module('ai-resumable-stream/ai-sdk', () => ({
  createResumableUIMessageStream: () => ({
    resumeStream: ({ streamId }: { streamId: string }) =>
      Promise.resolve(registered.has(streamId) ? [] : null),
    startStream: async (
      source: ReadableStream,
      { streamId }: { streamId: string }
    ) => {
      await sleep(1)
      registered.add(streamId)
      void source.pipeTo(new WritableStream()).catch(() => null)
      return { stream: source }
    },
    stopStream: () => Promise.resolve(),
  }),
}))

let releaseStep = () => {}
mock.module('./chat-step', () => ({
  streamChatStep: async () => {
    const step = Promise.withResolvers<undefined>()
    releaseStep = () => step.resolve(undefined)
    await step.promise
    return new ReadableStream({ start: (controller) => controller.close() })
  },
}))

const { ManagedRuntime } = await import('effect')
const { ChatStream } = await import('./chat-stream')
const runtime = ManagedRuntime.make(ChatStream.layer)
const chatStream = await runtime.runPromise(ChatStream)

const input = { key: 'tamery', messages: [], onFinish: () => {} } as never

beforeEach(() => {
  store.clear()
  registered.clear()
})

test('an attach while a turn starts streaming never frees the chat for a second producer', async () => {
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  const started = turn && runtime.runPromise(turn.start(input))
  await sleep(20)

  await runtime.runPromise(chatStream.resume('chat'))
  const second = await runtime.runPromise(chatStream.begin('chat'))

  releaseStep()
  await started
  expect(second).toBeNull()
})

test('a stop during setup keeps the chat claimed until that setup lets it go', async () => {
  const first = await runtime.runPromise(chatStream.begin('chat'))
  await runtime.runPromise(chatStream.stop('chat'))

  const second = runtime.runPromise(chatStream.begin('chat'))
  expect(await (first && runtime.runPromise(first.stopped))).toBe(true)
  expect(await (first && runtime.runPromise(first.start(input)))).toBeNull()
  await sleep(300)
  expect(store.get('ai:chat-stream:chat')).toStartWith('stopped:')

  await (first && runtime.runPromise(first.release))
  expect(await second).not.toBeNull()
})

test('only a call that only reads frees its claim soon; any other holds it an hour', async () => {
  const calls = {
    message: 'message_chat',
    note: 'propose_note',
    read: 'query',
    subagent: 'spawn_agent',
  }
  await Promise.all(
    Object.entries(calls).map(([toolCallId, toolName]) =>
      runtime.runPromise(
        chatStream.claimToolCall({
          chatId: 'chat',
          toolCallId,
          toolName,
          windowId: 'window',
        })
      )
    )
  )

  expect(expiries.get('ai:tool-call:chat:read')).toBe(60)
  expect(expiries.get('ai:tool-call:chat:subagent')).toBe(3600)
  expect(expiries.get('ai:tool-call:chat:message')).toBe(3600)
  expect(expiries.get('ai:tool-call:chat:note')).toBe(3600)
})

const claimRenewed = (toolName: string, windowId: string) =>
  runtime.runPromise(
    chatStream.claimToolCall({
      chatId: 'chat',
      toolCallId: 'renewed',
      toolName,
      windowId,
    })
  )

test('a renewal cannot change how long a call is held, and another window cannot take it', async () => {
  expect(await claimRenewed('query', 'window')).toBe(true)
  expect(await claimRenewed('query', 'window')).toBe(true)
  expect(await claimRenewed('execute', 'window')).toBe(false)
  expect(await claimRenewed('query', 'other-window')).toBe(false)
  expect(expiries.get('ai:tool-call:chat:renewed')).toBe(60)
})
