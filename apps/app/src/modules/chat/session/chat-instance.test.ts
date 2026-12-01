import { expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { Effect, Layer, ManagedRuntime } from 'effect'

const agent = { id: 'claude', name: 'Claude Code' }
const noAnswer = async function* noAnswer() {}
mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsCollection: {
      get: (id: string) => (id === 'own' ? { agent } : { agent: null }),
    },
  }),
}))
const streamed: unknown[] = []
mock.module('~/lib/orpc', () => ({
  orpc: {
    ai: {
      stream: {
        call: (input: unknown) => {
          streamed.push(input)
          return Promise.resolve(noAnswer())
        },
      },
    },
  },
}))
const sentToAgent: { fresh: boolean; message: AppUIMessage }[] = []
mock.module('../agent/agent-transport', () => ({
  saveAgentAnswer: () => Effect.void,
  sendToAgent: (turn: (typeof sentToAgent)[number]) =>
    Effect.sync(() => {
      sentToAgent.push(turn)
      return new ReadableStream()
    }),
}))
mock.module('../approval/auto-approval', () => ({ autoApprove: () => {} }))
mock.module('../tools/chat-tools', () => ({ chatToolRuns: {} }))
mock.module('~/lib/runtime', () => ({
  runtime: ManagedRuntime.make(Layer.empty),
}))

const { getChatInstance, onChatFinish } = await import('./chat-instance')

const asked: AppUIMessage = {
  id: 'asked',
  parts: [{ text: 'Rename it', type: 'text' }],
  role: 'user',
}
const transportOf = (chatId: string) =>
  (
    getChatInstance({
      chatId,
      connectionResourceId: 'resource',
    }) as unknown as {
      transport: {
        sendMessages: (options: {
          messageId?: string
          messages: AppUIMessage[]
          trigger: 'regenerate-message' | 'submit-message'
        }) => Promise<unknown>
      }
    }
  ).transport

test("a chat with an agent sends to it, and an edit or retry starts the agent's session over", async () => {
  const transport = transportOf('own')
  await transport.sendMessages({ messages: [asked], trigger: 'submit-message' })
  await transport.sendMessages({
    messageId: 'asked',
    messages: [asked],
    trigger: 'submit-message',
  })
  await transport.sendMessages({
    messages: [asked],
    trigger: 'regenerate-message',
  })

  expect(sentToAgent.map(({ fresh }) => fresh)).toEqual([false, true, true])
  expect(streamed).toHaveLength(0)
})

test('a chat without an agent runs on Tamery', async () => {
  await transportOf('tamery').sendMessages({
    messages: [asked],
    trigger: 'submit-message',
  })

  expect(streamed).toHaveLength(1)
})

test('every chat waiting on another chat hears it finish', async () => {
  const heard: string[] = []
  onChatFinish('relay-target', () => heard.push('first'))
  onChatFinish('relay-target', () => heard.push('second'))

  await getChatInstance({
    chatId: 'relay-target',
    connectionResourceId: 'resource',
  }).sendMessage({ text: 'Count orders' })

  expect(heard).toEqual(['first', 'second'])
})
