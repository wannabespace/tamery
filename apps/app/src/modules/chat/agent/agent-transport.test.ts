import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { Effect } from 'effect'

const saved: unknown[] = []
let saveFails = false
mock.module('~/lib/api', () => ({
  api: {
    chats: {
      saveAgentTurn: (input: unknown) =>
        Effect.suspend(() => {
          saved.push(input)
          return saveFails ? Effect.fail(new Error('offline')) : Effect.void
        }),
    },
  },
}))
mock.module('~/lib/posthog', () => ({ posthog: { capture: () => {} } }))
mock.module('~/core/user/mcp-servers', () => ({
  getAgentMcpServers: () => Promise.resolve([]),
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
Object.assign(globalThis, {
  window: {
    electron: {
      acp: {
        cancel: () => Promise.resolve(),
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
const send = (fresh = false) =>
  Effect.runPromise(
    sendToAgent({
      ...turn,
      abortSignal: undefined,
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
  saved.length = 0
  prompts.length = 0
  toasts.length = 0
  saveFails = false
  answer = () => Promise.resolve('end_turn')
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
      mcpServers: [],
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
  await Effect.runPromise(
    saveAgentAnswer({ ...turn, messages: [asked, reply], provider })
  )
  expect(toasts).toHaveLength(1)

  saveFails = false
  await toasts[0]?.action.onClick()
  expect(saved).toHaveLength(2)
  expect(toasts).toHaveLength(1)
})
