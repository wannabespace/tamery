import { beforeEach, expect, mock, test } from 'bun:test'
import { setTimeout as sleep } from 'node:timers/promises'

import type { FailedProvider } from '../../message'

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
    if (next === undefined) {
      store.delete(key)
      return Promise.resolve(0)
    }
    store.set(key, next)
    return Promise.resolve(1)
  },
  get: (key: string) => Promise.resolve(store.get(key) ?? null),
  mGet: (keys: string[]) =>
    Promise.resolve(keys.map((key) => store.get(key) ?? null)),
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

const registered = new Set<string>()
let stopStream = (_options: { streamId: string }) => Promise.resolve()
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
    stopStream: (options: { streamId: string }) => stopStream(options),
  }),
}))

let releaseStep = () => {}
let stepOnEnd = (_message: unknown) => {}
let stepOnError = (
  _error: unknown,
  _failed: FailedProvider[],
  _interrupted: boolean
) => ''
mock.module('./chat-step', () => ({
  streamChatStep: async ({
    onEnd,
    onError,
  }: {
    onEnd: typeof stepOnEnd
    onError: typeof stepOnError
  }) => {
    stepOnEnd = onEnd
    stepOnError = onError
    const step = Promise.withResolvers<undefined>()
    releaseStep = () => step.resolve(undefined)
    await step.promise
    return new ReadableStream({ start: (controller) => controller.close() })
  },
}))

const logged: unknown[] = []
const { NodeRedis } = await import('@effect/platform-node')
const { APICallError } = await import('ai')
const { Layer, Logger, ManagedRuntime } = await import('effect')
const { ChatStream } = await import('./chat-stream')
const runtime = ManagedRuntime.make(
  ChatStream.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client } as never),
        Logger.layer([Logger.make(({ message }) => logged.push(message))])
      )
    )
  )
)
const chatStream = await runtime.runPromise(ChatStream)

const inputFor = (kind: string) =>
  ({
    candidates: [{ provider: { kind } }],
    messages: [],
    onFinish: () => {},
  }) as never
const input = inputFor('claude')

beforeEach(() => {
  store.clear()
  registered.clear()
  logged.length = 0
})

test('a provider error in the stream is logged without its content, and the failed providers are named', async () => {
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  const started = turn && runtime.runPromise(turn.start(input))
  await sleep(20)

  const shown = stepOnError(
    new APICallError({
      message: 'hunter2',
      requestBodyValues: {},
      statusCode: 429,
      url: 'https://provider.test',
    }),
    [],
    false
  )
  const failed: FailedProvider[] = [
    { id: 'claude', kind: 'agent', name: 'Claude Code', status: 'invalid' },
    { id: 'openai', kind: 'openai', name: 'OpenAI', status: 'limited' },
  ]
  const named = stepOnError(new Error('offline'), failed, false)
  const cut = stepOnError(new Error('offline'), failed, true)
  releaseStep()
  await started
  expect([shown, named, cut]).toEqual([
    'None of your providers could answer. Their status is in Settings → AI.',
    'None of your providers could answer: Claude Code isn’t signed in, OpenAI hit its limit. Their status is in Settings → AI.',
    'The answer stopped partway because its provider failed. Send the message again to retry.',
  ])
  expect(logged).toContainEqual([
    `chat stream ${turn?.id} failed`,
    { status: 429, type: 'AI_APICallError' },
  ])
})

test('an answer that failed partway ends as failed', async () => {
  const onFinish = mock()
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  const started =
    turn &&
    runtime.runPromise(
      turn.start({
        candidates: [{ provider: { kind: 'claude' } }],
        messages: [],
        onFinish,
      } as never)
    )
  await sleep(20)

  stepOnEnd('answered')
  stepOnError(new Error('offline'), [], true)
  stepOnEnd('cut')
  releaseStep()
  await started

  expect(onFinish.mock.calls).toEqual([
    ['answered', false],
    ['cut', true],
  ])
})

test('a failed turn only Tamery could answer points nowhere near Settings', async () => {
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  const started = turn && runtime.runPromise(turn.start(inputFor('tamery')))
  await sleep(20)

  const shown = stepOnError(new Error('offline'), [], false)
  releaseStep()
  await started
  expect(shown).toBe(
    'The model could not answer right now. Try again in a moment.'
  )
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
    memory: 'update_memory',
    read: 'query',
    subagent: 'spawn_agent',
  }
  await Promise.all(
    Object.entries(calls).map(([toolCallId, toolName]) =>
      runtime.runPromise(
        chatStream.claimToolCall({
          chatId: 'chat',
          resumes: false,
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
  expect(expiries.get('ai:tool-call:chat:memory')).toBe(3600)
})

const claimRenewed = (toolName: string, windowId: string) =>
  runtime.runPromise(
    chatStream.claimToolCall({
      chatId: 'chat',
      resumes: false,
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

const take = (toolCallId: string, windowId: string, resumes: boolean) =>
  runtime.runPromise(
    chatStream.claimToolCall({
      chatId: 'chat',
      resumes,
      toolCallId,
      toolName: 'execute',
      windowId,
    })
  )

const resumesStop = (toolCallIds: string[]) =>
  runtime.runPromise(chatStream.resumesStop('chat', toolCallIds))

test('two windows: only the call the user took after Stop resumes the turn', async () => {
  expect(await take('auto-change', 'auto-window', false)).toBe(true)
  expect(await take('auto-change', 'user-window', true)).toBe(false)
  expect(await take('user-run', 'user-window', true)).toBe(true)

  expect(await resumesStop(['auto-change'])).toBe(false)
  expect(await resumesStop(['user-run'])).toBe(true)
  expect(await resumesStop([])).toBe(false)
})

test('a request the model refuses as it is points to compacting, never to Settings', async () => {
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  const started = turn && runtime.runPromise(turn.start(input))
  await sleep(20)

  const shown = stepOnError(
    new APICallError({
      message: 'too long',
      requestBodyValues: {},
      statusCode: 413,
      url: 'https://provider.test',
    }),
    [],
    false
  )
  releaseStep()
  await started
  expect(shown).toStartWith('The model refused this message as it is')
})

test('a stop that loses the race to the stream starting stops that stream', async () => {
  const stopped: string[] = []
  const turn = await runtime.runPromise(chatStream.begin('chat'))
  store.set('ai:chat-stream:chat', turn?.id ?? '')
  const { get } = client
  let reads = 0
  client.get = (key: string) => {
    reads += 1
    return Promise.resolve(
      reads === 1 ? `setup:${turn?.id}` : (store.get(key) ?? null)
    )
  }
  stopStream = ({ streamId }) => {
    stopped.push(streamId)
    return Promise.resolve()
  }
  await runtime.runPromise(chatStream.stop('chat'))
  client.get = get
  expect(stopped).toEqual([turn?.id ?? ''])
})

test('a release never frees a claim that is no longer its own', async () => {
  const first = await runtime.runPromise(chatStream.begin('chat'))
  store.set('ai:chat-stream:chat', 'setup:other')
  await (first && runtime.runPromise(first.release))
  expect(store.get('ai:chat-stream:chat')).toBe('setup:other')
})
