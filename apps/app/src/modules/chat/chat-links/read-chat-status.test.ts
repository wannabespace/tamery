import { expect, mock, test } from 'bun:test'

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
]
let runsElsewhere = false

mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsMessagesCollection: { toArray: messages },
    chatsMessagesPartsCollection: { toArray: parts },
  }),
}))
mock.module('~/lib/orpc', () => ({
  orpc: {
    ai: { chatRunning: { call: () => Promise.resolve(runsElsewhere) } },
  },
}))
mock.module('../session/chat-instance', () => ({
  getChatInstance: () => ({ messages: [], status: 'ready' }),
}))

const { getStoredMessages, readChatStatus } = await import('./read-chat-status')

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

test('a chat another window runs is running even after an answer is stored', async () => {
  const chat = { connectionResourceId: 'resource', id: 'chat' }
  expect(await readChatStatus(chat)).toBe('done')

  runsElsewhere = true
  expect(await readChatStatus(chat)).toBe('running')
})
