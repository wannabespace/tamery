import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

const saved: unknown[] = []
let saveFails = false
mock.module('~/lib/orpc', () => ({
  orpc: {
    chats: {
      saveAgentTurn: {
        call: (input: unknown) => {
          saved.push(input)
          return saveFails
            ? Promise.reject(new Error('offline'))
            : Promise.resolve()
        },
      },
    },
  },
}))
mock.module('~/lib/posthog', () => ({ posthog: { capture: () => {} } }))
const toasts: { action: { onClick: () => unknown } }[] = []
mock.module('sonner', () => ({
  toast: {
    error: (_message: string, options: (typeof toasts)[number]) => {
      toasts.push(options)
    },
  },
}))
const prompts: unknown[] = []
Object.assign(globalThis, {
  window: {
    electron: {
      acp: {
        cancel: () => Promise.resolve(),
        onEvent: () => () => {},
        prompt: (prompt: unknown) => {
          prompts.push(prompt)
          return Promise.resolve('end_turn')
        },
      },
    },
  },
})

const { saveAgentAnswer, sendToAgent } = await import('./agent-transport')

const turn = {
  agent: { id: 'claude', name: 'Claude Code' },
  chatId: 'chat',
  connectionResourceId: 'resource',
}
const asked: AppUIMessage = {
  id: 'asked',
  parts: [{ text: 'Rename the column', type: 'text' }],
  role: 'user',
}

beforeEach(() => {
  saved.length = 0
  prompts.length = 0
  toasts.length = 0
  saveFails = false
})

test('the question is saved before the agent hears it, so a closed window keeps it', async () => {
  const stream = await sendToAgent({
    ...turn,
    abortSignal: undefined,
    fresh: true,
    message: asked,
  })
  await Array.fromAsync(stream)

  expect(saved).toEqual([{ ...turn, messages: [asked] }])
  expect(prompts).toEqual([
    {
      agentId: 'claude',
      chatId: 'chat',
      fresh: true,
      text: 'Rename the column',
    },
  ])
})

test('a question Tamery cannot save never reaches the agent', async () => {
  saveFails = true

  await expect(
    sendToAgent({
      ...turn,
      abortSignal: undefined,
      fresh: false,
      message: asked,
    })
  ).rejects.toThrow('offline')
  expect(prompts).toHaveLength(0)
})

test('an answer that fails to save says so and saves again on Retry', async () => {
  saveFails = true
  const answer: AppUIMessage = {
    id: 'answer',
    parts: [{ text: 'Done', type: 'text' }],
    role: 'assistant',
  }
  await saveAgentAnswer({ ...turn, messages: [asked, answer] })
  expect(toasts).toHaveLength(1)

  saveFails = false
  await toasts[0]?.action.onClick()
  expect(saved).toHaveLength(2)
  expect(toasts).toHaveLength(1)
})
