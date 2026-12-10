import { beforeEach, expect, mock, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'
import { createToolCallClaims } from '@tamery/chat/claims'
import { Effect, Layer } from 'effect'

import type { ChatStatus } from './chat-status'

const chats = new Map<
  string,
  {
    connectionResourceId: string
    id: string
    parentChatId: string | null
    title: string | null
  }
>([
  [
    'sender',
    {
      connectionResourceId: 'r1',
      id: 'sender',
      parentChatId: null,
      title: 'Orders',
    },
  ],
  [
    'target',
    {
      connectionResourceId: 'r2',
      id: 'target',
      parentChatId: null,
      title: 'Billing',
    },
  ],
  [
    'child',
    {
      connectionResourceId: 'r1',
      id: 'child',
      parentChatId: 'sender',
      title: 'Sub',
    },
  ],
  [
    'gone',
    {
      connectionResourceId: 'r9',
      id: 'gone',
      parentChatId: null,
      title: 'Old',
    },
  ],
])
mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsCollection: { get: (id: string) => chats.get(id) },
    connectionsResourcesCollection: { has: (id: string) => id !== 'r9' },
  }),
}))
let targetStatus: ChatStatus = 'done'
mock.module('./read-chat-status', () => ({
  readChatStatus: () => Effect.succeed(targetStatus),
}))
mock.module('~/core/runtime/runtime', () => ({ runtime: {} }))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => {} },
}))
mock.module('../session/deliver', () => ({ deliverMessage: mock() }))
const sent: AppUIMessage[] = []
let finish: ((event: unknown) => void) | null = null
let refusesSend = false
const instance = {
  get lastMessage(): AppUIMessage | undefined {
    return this.messages.at(-1)
  },
  messages: [] as AppUIMessage[],
  onStatus: null as (() => void) | null,
  sendMessage: (message: AppUIMessage) => {
    sent.push(message)
    instance.messages = [message]
    if (refusesSend) {
      finish?.({
        isAbort: false,
        isError: true,
        message: { parts: [] },
        messages: instance.messages,
      })
    } else {
      instance.status = 'streaming'
      instance.onStatus?.()
    }
    return Promise.resolve()
  },
  status: 'ready',
  '~registerStatusCallback': (onChange: () => void) => {
    instance.onStatus = onChange
    return () => {
      instance.onStatus = null
    }
  },
}
const { heldToolCallsStore, onHeldCall } = createToolCallClaims({
  unreachableReason: () => Effect.succeed(null),
})
mock.module('../session/chat-client', () => ({
  getChatInstance: () => instance,
  onHeldCall,
  toolRuns: {},
}))
mock.module('../session/chat-instance', () => ({
  onChatFinish: (_chatId: string, listener: (event: unknown) => void) => {
    finish = listener
    return () => {
      finish = null
    }
  },
}))

mock.module('~/core/auth/auth', () => ({ bearerToken: { get: () => null } }))
mock.module('~/utils/error', () => ({ handleUpdateRequired: () => {} }))
mock.module('~/core/api/urls', () => ({
  apiUrl: 'https://api.test',
  proxyUrl: 'https://proxy.test',
}))
const { ApiClient } = await import('~/core/api/api')
const { MAX_MESSAGES_PER_TURN, messageChat } = await import('./message-chat')

const call = (n: number): AppUIMessage['parts'][number] => ({
  input: { chatId: 'target', message: 'Count invoices', wait: false },
  state: 'input-available',
  toolCallId: `t${n}`,
  type: 'tool-message_chat',
})

const send = (chatId: string, { calls = 1, wait = false } = {}) =>
  Effect.runPromise(
    messageChat({
      input: { chatId, message: 'Count invoices', wait },
      sender: {
        id: 'sender',
        messages: [
          { id: 'u', parts: [{ text: 'hi', type: 'text' }], role: 'user' },
          {
            id: 'a',
            parts: Array.from({ length: calls }, (_, n) => call(n)),
            role: 'assistant',
          },
        ],
      } as never,
      signal: new AbortController().signal,
    }).pipe(Effect.provide(Layer.succeed(ApiClient, {} as never)))
  )

beforeEach(() => {
  sent.length = 0
  targetStatus = 'done'
  refusesSend = false
  instance.status = 'ready'
  instance.messages = []
})

test('the message reaches the other chat marked as from this chat', async () => {
  expect(await send('target')).toEqual({
    answer: null,
    chatId: 'target',
    status: 'running',
  })
  expect(sent[0]?.parts).toEqual([
    { data: { chatId: 'sender', title: 'Orders' }, type: 'data-sender' },
    { text: 'Count invoices', type: 'text' },
  ])
})

test('a message the other chat refuses reads as failed, never as working', async () => {
  refusesSend = true
  expect(await send('target')).toEqual({
    answer: null,
    chatId: 'target',
    status: 'failed',
  })
})

test('a chat reaches neither itself, a subagent nor a chat out of reach', async () => {
  await expect(send('sender')).rejects.toThrow('itself')
  await expect(send('child')).rejects.toThrow('No chat')
  await expect(send('gone')).rejects.toThrow('No chat')
  await expect(send('missing')).rejects.toThrow('No chat')
  expect(sent).toHaveLength(0)
})

test('a busy chat takes no message', async () => {
  targetStatus = 'running'
  await expect(send('target')).rejects.toThrow('working')
  targetStatus = 'waiting'
  await expect(send('target')).rejects.toThrow('waiting')
  expect(sent).toHaveLength(0)
})

test('one answer sends a capped number of messages', async () => {
  await send('target', { calls: MAX_MESSAGES_PER_TURN })
  await expect(
    send('target', { calls: MAX_MESSAGES_PER_TURN + 1 })
  ).rejects.toThrow('At most')
})

test('waiting returns the answer once the other chat finishes', async () => {
  const reply = send('target', { wait: true })
  await Promise.resolve()
  await Promise.resolve()
  const answer = {
    id: 'b',
    parts: [{ type: 'step-start' }, { text: '42 invoices', type: 'text' }],
    role: 'assistant',
  }
  finish?.({
    isAbort: false,
    isError: false,
    message: answer,
    messages: [...instance.messages, answer],
  })
  expect(await reply).toEqual({
    answer: '42 invoices',
    chatId: 'target',
    status: 'done',
  })
})

const answerOf = (text: string) => ({
  id: text,
  parts: [{ type: 'step-start' }, { text, type: 'text' }],
  role: 'assistant',
})

test("another sender's turn in the same chat never answers this one", async () => {
  const reply = send('target', { wait: true })
  await Promise.resolve()
  await Promise.resolve()
  const mine = instance.messages
  const theirs = {
    id: 'theirs',
    parts: [{ text: 'Count refunds', type: 'text' }],
    role: 'user',
  }
  finish?.({
    isAbort: false,
    isError: false,
    message: answerOf('3 refunds'),
    messages: [...mine, theirs, answerOf('3 refunds')],
  })
  finish?.({
    isAbort: false,
    isError: false,
    message: answerOf('42 invoices'),
    messages: [...mine, answerOf('42 invoices')],
  })
  expect(await reply).toMatchObject({ answer: '42 invoices', status: 'done' })
})

test('a read the other chat holds as unreachable reports waiting instead of hanging', async () => {
  const reply = send('target', { wait: true })
  await Promise.resolve()
  await Promise.resolve()
  instance.messages = [
    ...instance.messages,
    {
      id: 'b',
      parts: [
        { type: 'step-start' },
        { text: 'Reading invoices', type: 'text' },
        {
          input: { connectionId: 'c', resource: null, statement: 'select 1' },
          state: 'input-available',
          toolCallId: 'held-read',
          type: 'tool-query',
        },
      ],
      role: 'assistant',
    },
  ]
  heldToolCallsStore.set({ 'held-read': 'Open the desktop app.' })
  expect(await reply).toEqual({
    answer: 'Reading invoices',
    chatId: 'target',
    status: 'waiting',
  })
  heldToolCallsStore.set({})
})
