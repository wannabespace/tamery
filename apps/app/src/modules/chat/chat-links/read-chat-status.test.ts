import { expect, mock, test } from 'bun:test'

import { Effect, Layer } from 'effect'

const at = (minute: number) => new Date(Date.UTC(2026, 10, 30, 9, minute))
const messages = [
  {
    chatId: 'chat',
    createdAt: at(2),
    id: 'answer',
    metadata: null,
    role: 'assistant',
  },
  { chatId: 'chat', createdAt: at(1), id: 'ask', metadata: null, role: 'user' },
  {
    chatId: 'other',
    createdAt: at(0),
    id: 'elsewhere',
    metadata: null,
    role: 'user',
  },
  {
    chatId: 'agent',
    createdAt: at(3),
    id: '019ad1b2-0002',
    metadata: null,
    role: 'assistant',
  },
  {
    chatId: 'agent',
    createdAt: at(3),
    id: '019ad1b2-0001',
    metadata: null,
    role: 'user',
  },
]
const parts = [
  { messageId: 'answer', order: 1, part: { text: 'second', type: 'text' } },
  {
    messageId: 'elsewhere',
    order: 0,
    part: { text: 'other chat', type: 'text' },
  },
  { messageId: 'answer', order: 0, part: { text: 'first', type: 'text' } },
  { messageId: 'ask', order: 0, part: { text: 'How many?', type: 'text' } },
  { messageId: '019ad1b2-0002', order: 0, part: { text: '12', type: 'text' } },
  {
    messageId: '019ad1b2-0001',
    order: 0,
    part: { text: 'How many?', type: 'text' },
  },
]
let runsElsewhere = false

mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsMessagesCollection: { toArray: messages },
    chatsMessagesPartsCollection: { toArray: parts },
  }),
}))
mock.module('../session/chat-client', () => ({
  getChatInstance: () => ({ messages: [], status: 'ready' }),
}))

mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
const { readChatStatus } = await import('./read-chat-status')
const { getStoredMessages } = await import('../session/stored-messages')
const api = Layer.succeed(ApiClient, {
  IsChatRunning: () => Effect.sync(() => runsElsewhere),
} as never)

test("a chat's stored messages come oldest first with their parts in order", () => {
  expect(
    getStoredMessages('chat').map(({ id, parts: said }) => ({
      id,
      said: said.map((part) => (part.type === 'text' ? part.text : '')),
    }))
  ).toEqual([
    { id: 'ask', said: ['How many?'] },
    { id: 'answer', said: ['first', 'second'] },
  ])
})

test('an agent turn saved in one transaction keeps its question first', () => {
  expect(getStoredMessages('agent').map(({ role }) => role)).toEqual([
    'user',
    'assistant',
  ])
})

test('a chat another window runs is running even after an answer is stored', async () => {
  const chat = { connectionResourceId: 'resource', id: 'chat' }
  expect(
    await Effect.runPromise(readChatStatus(chat).pipe(Effect.provide(api)))
  ).toBe('done')

  runsElsewhere = true
  expect(
    await Effect.runPromise(readChatStatus(chat).pipe(Effect.provide(api)))
  ).toBe('running')
})
