import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { AGENT_SIGNED_OUT_ERROR } from '@tamery/shared/ai/provider'
import { Effect, Layer, ManagedRuntime } from 'effect'

const limitsModule = await import('@tamery/ai/limits')
mock.module('@tamery/ai/limits', () => ({
  ...limitsModule,
  CHAT_LIMITS: { ...limitsModule.CHAT_LIMITS, firstWordMs: 20 },
}))
const saved: unknown[] = []
let saveFails = false
let pins: Record<string, string> = {}
mock.module('../stores', () => ({
  chatProviderPinsValue: { get: () => pins },
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
const played: string[] = []
mock.module('../sounds/sounds', () => ({
  playChatSound: (sound: string) => Effect.sync(() => played.push(sound)),
}))
mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
mock.module('~/core/runtime/runtime', () => ({
  runtime: ManagedRuntime.make(
    Layer.succeed(ApiClient, {
      SaveAgentTurn: (input: unknown) =>
        Effect.suspend(() => {
          saved.push(input)
          return saveFails ? Effect.fail(new Error('offline')) : Effect.void
        }),
    } as never)
  ),
}))
const toasts: { action: { onClick: () => unknown } }[] = []
mock.module('sonner', () => ({
  toast: {
    error: (_message: string, options: (typeof toasts)[number]) => {
      toasts.push(options)
    },
  },
}))
const prompts: unknown[] = []
let listener: ((event: unknown) => void) | null = null
let answer: () => Promise<string> = () => Promise.resolve('end_turn')
let limits: Record<string, { resetsAt: number; utilization: number }> = {}
let cancelled: Promise<unknown> = Promise.resolve()
Object.assign(globalThis, {
  window: {
    electron: {
      acp: {
        cancel: () => cancelled,
        limits: () => Promise.resolve(limits),
        onEvent: (next: (event: unknown) => void) => {
          listener = next
          return () => {
            listener = null
          }
        },
        prompt: (prompt: unknown) => {
          prompts.push(prompt)
          return answer()
        },
      },
    },
  },
})

const { runtime } = await import('~/core/runtime/runtime')
const { saveAgentAnswer, sendToAgent } = await import('./agent-transport')

const provider = { agentId: 'claude', id: 'agent-row', name: 'Claude Code' }
const turn = { chatId: 'chat', connectionResourceId: 'resource' }
const asked: AppUIMessage = {
  id: 'asked',
  parts: [{ text: 'Rename the column', type: 'text' }],
  role: 'user',
}
const fallbackChunks = [{ type: 'start' }, { type: 'finish' }] as const
const fallBack = mock(() =>
  Effect.succeed(
    new ReadableStream({
      start: (controller) => {
        for (const chunk of fallbackChunks) {
          controller.enqueue(chunk)
        }
        controller.close()
      },
    })
  )
)
const codexFailed = {
  id: 'codex-row',
  kind: 'agent',
  name: 'Codex',
  status: 'invalid',
} as const
const send = (fresh = false) =>
  runtime.runPromise(
    sendToAgent({
      ...turn,
      abortSignal: undefined,
      failedProviders: [codexFailed],
      fallBack,
      fresh,
      message: asked,
      provider,
    })
  )
const say = (text: string) =>
  listener?.({
    chatId: 'chat',
    event: {
      kind: 'update',
      update: {
        content: { text, type: 'text' },
        sessionUpdate: 'agent_message_chunk',
      },
    },
  })

beforeEach(() => {
  played.length = 0
  saved.length = 0
  prompts.length = 0
  toasts.length = 0
  saveFails = false
  answer = () => Promise.resolve('end_turn')
  limits = {}
  fallBack.mockClear()
})

test('the question is saved before the agent hears it, so a closed window keeps it', async () => {
  await Array.fromAsync(await send(true))

  expect(saved).toEqual([
    { ...turn, messages: [asked], providerId: 'agent-row' },
  ])
  expect(prompts).toEqual([
    {
      agentId: 'claude',
      chatId: 'chat',
      fresh: true,
      text: 'Rename the column',
    },
  ])
})

test('a question Tamery cannot save never reaches the agent and goes to the next provider', async () => {
  saveFails = true

  expect(await Array.fromAsync(await send())).toEqual([...fallbackChunks])
  expect(prompts).toHaveLength(0)
  expect(fallBack).toHaveBeenCalledTimes(1)
})

test('an agent that fails before its first word hands the turn to the next provider', async () => {
  answer = () => Promise.reject(new Error('Usage limit reached'))

  expect(await Array.fromAsync(await send())).toEqual([...fallbackChunks])
  expect(fallBack).toHaveBeenCalledTimes(1)
})

test('the agents that failed before this one reach the window with its first word', async () => {
  answer = () => {
    say('Renaming')
    return Promise.resolve('end_turn')
  }

  const [start] = await Array.fromAsync(await send())

  expect(start).toMatchObject({
    messageMetadata: {
      failedProviders: [codexFailed],
      provider: { id: 'agent-row', kind: 'agent', name: 'Claude Code' },
    },
    type: 'start',
  })
})

const failedWith = async () => {
  fallBack.mockClear()
  await Array.fromAsync(await send())
  return (fallBack.mock.calls[0] as unknown[] | undefined)?.[1]
}

test('an agent that fails before its first word says why: not signed in, a plan limit it reported, or no answer', async () => {
  answer = () => Promise.reject(new Error(AGENT_SIGNED_OUT_ERROR))
  const signedOut = await failedWith()
  answer = () => Promise.reject(new Error('Usage limit reached'))
  limits = { five_hour: { resetsAt: 2e9, utilization: 1 } }
  const limited = await failedWith()
  limits = { five_hour: { resetsAt: 2e9, utilization: 0.5 } }
  const unanswered = await failedWith()

  const agent = { id: 'agent-row', kind: 'agent', name: 'Claude Code' }
  expect([signedOut, limited, unanswered]).toEqual([
    { ...agent, status: 'invalid' },
    { ...agent, status: 'limited' },
    { ...agent, status: 'unavailable' },
  ])
})

test('an agent that ends its turn without a word, or only an empty one, fails like any other and hands the turn on', async () => {
  const silent = await failedWith()
  answer = () => {
    say('')
    return Promise.resolve('end_turn')
  }
  const blank = await failedWith()

  const agent = { id: 'agent-row', kind: 'agent', name: 'Claude Code' }
  expect([silent, blank]).toEqual([
    { ...agent, status: 'unavailable' },
    { ...agent, status: 'unavailable' },
  ])
})

test('an empty first word does not count, the next real one answers', async () => {
  answer = () => {
    say('')
    say('Renaming')
    return Promise.resolve('end_turn')
  }

  const output = await Array.fromAsync(await send())

  expect(fallBack).not.toHaveBeenCalled()
  expect(output).toMatchObject([
    { type: 'start' },
    { type: 'start-step' },
    { type: 'text-start' },
    { delta: 'Renaming', type: 'text-delta' },
    { type: 'text-end' },
    { type: 'finish-step' },
    { type: 'finish' },
  ])
})

test('a word or an end that comes after the first-word timeout stays out of the answer', async () => {
  answer = async () => {
    await Bun.sleep(40)
    say('Late')
    return 'end_turn'
  }

  const output = await Array.fromAsync(await send())
  await Bun.sleep(60)

  expect(output).toEqual([...fallbackChunks])
  expect(fallBack).toHaveBeenCalledTimes(1)
  expect(listener).toBeNull()
})

test('Stop before the first word is not a failure and hands nothing on', async () => {
  const stopped = Promise.withResolvers<string>()
  answer = () => stopped.promise
  const stream = await send()
  await Bun.sleep(1)
  await stream.cancel()
  stopped.resolve('cancelled')
  await Bun.sleep(40)

  expect(fallBack).not.toHaveBeenCalled()
})

test('an agent that fails mid-answer shows the error instead of mixing in another provider', async () => {
  answer = () => {
    say('Renaming')
    return Promise.reject(new Error('Agent crashed'))
  }

  await expect(Array.fromAsync(await send())).rejects.toThrow('Agent crashed')
  expect(fallBack).not.toHaveBeenCalled()
})

test('an answer that fails to save says so and saves again on Retry', async () => {
  saveFails = true
  const reply: AppUIMessage = {
    id: 'answer',
    parts: [{ text: 'Done', type: 'text' }],
    role: 'assistant',
  }
  await runtime.runPromise(
    saveAgentAnswer({ ...turn, messages: [asked, reply], provider })
  )
  expect(toasts).toHaveLength(1)

  saveFails = false
  await toasts[0]?.action.onClick()
  expect(saved).toHaveLength(2)
  expect(toasts).toHaveLength(1)
})

test('an answer asks for an AI title only in a chat not pinned to its agent', async () => {
  const reply: AppUIMessage = {
    id: 'answer',
    parts: [{ text: 'Done', type: 'text' }],
    role: 'assistant',
  }
  const save = () =>
    runtime.runPromise(
      saveAgentAnswer({ ...turn, messages: [asked, reply], provider })
    )
  await save()
  pins = { [turn.chatId]: provider.id }
  await save()
  pins = {}
  expect(saved.slice(-2)).toMatchObject([{ aiTitle: true }, { aiTitle: false }])
})

test('a message sent right after Stop waits until the agent takes the cancel', async () => {
  const cancel = Promise.withResolvers()
  cancelled = cancel.promise
  answer = () => Promise.withResolvers<string>().promise
  const stopped = await send()
  await Bun.sleep(1)
  await stopped.cancel()

  answer = () => Promise.resolve('end_turn')
  const next = Array.fromAsync(await send())
  await Bun.sleep(1)
  expect(prompts).toHaveLength(1)

  cancel.resolve(null)
  await next
  expect(prompts).toHaveLength(2)
  cancelled = Promise.resolve()
})

test('a permission request from the agent plays the Allow sound', async () => {
  answer = () => {
    listener?.({
      chatId: 'chat',
      event: {
        id: 'ask-1',
        kind: 'permission',
        toolCall: { kind: 'execute', title: 'rm -rf build', toolCallId: 'c' },
      },
    })
    return Promise.resolve('end_turn')
  }

  await Array.fromAsync(await send())

  expect(played).toEqual(['warning'])
})
