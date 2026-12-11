import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

import type { AiProvider } from '~/core/user/ai-providers'

let pins: Record<string, string> = {}
let unread: string[] = []
const events: [string, unknown][] = []
const stopped: string[] = []
const forgotten: string[] = []
mock.module('../stores', () => ({
  chatDraftWrites: { clear: () => {} },
  chatFilesStore: () => ({ set: () => {} }),
  chatProviderPinsValue: {
    set: (update: (current: typeof pins) => typeof pins) => {
      pins = update(pins)
    },
  },
  unreadChatsValue: {
    set: (update: (current: string[]) => string[]) => {
      unread = update(unread)
    },
  },
}))
mock.module('~/core/api/rpc', () => ({
  rpc: {
    AbortChatStream: {
      call: ({ chatId }: { chatId: string }) =>
        stopped.push(`stream:${chatId}`),
    },
  },
}))
mock.module('../session/chat-client', () => ({
  getChatInstance: ({ chatId }: { chatId: string }) => ({
    stop: () => stopped.push(`chat:${chatId}`),
  }),
  toolRuns: { stop: (chatId: string) => stopped.push(`tools:${chatId}`) },
}))
mock.module('../limits/waits', () => ({
  forgetLimits: (chatId: string) => forgotten.push(chatId),
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: {
    capture: (event: string, properties: unknown) =>
      events.push([event, properties]),
  },
}))
mock.module('~/core/collections', () => ({
  getCollections: () => ({
    chatsCollection: { delete: () => {}, has: (id: string) => id === 'chat' },
  }),
  mutateOffline: () => {},
}))
mock.module('~/core/tabs/actions', () => ({ removeTabs: () => {} }))
mock.module('~/core/auth/last-location', () => ({
  history: { location: { pathname: '/' } },
}))
mock.module('../tab', () => ({ chatTabId: (chatId: string) => chatId }))

Object.assign(globalThis, { window: {} })

const { chatActions } = await import('./chat-actions')

const agent = { id: 'agent-row', kind: 'agent' } as AiProvider

beforeEach(() => {
  pins = { other: 'key-row' }
  unread = ['chat', 'other']
  events.length = 0
  stopped.length = 0
  forgotten.length = 0
})

test('deleting a chat stops its turn, its unread mark and its wait for a limit', () => {
  chatActions.remove('resource', 'chat')
  expect(stopped).toEqual(['tools:chat', 'stream:chat', 'chat:chat'])
  expect(unread).toEqual(['other'])
  expect(forgotten).toEqual(['chat'])
})

test('deleting a draft stops nothing on the server', () => {
  chatActions.remove('resource', 'draft')
  expect(stopped).toEqual([])
})

test('choosing a provider pins only this chat to it', () => {
  Effect.runSync(chatActions.pinProvider('chat', agent))
  expect(pins).toEqual({ chat: 'agent-row', other: 'key-row' })
  expect(events).toEqual([
    ['ai_chat_provider_pinned', { kind: 'agent', pinned: true }],
  ])
})

test('choosing Automatic removes only this chat pin', () => {
  Effect.runSync(chatActions.pinProvider('chat', agent))
  Effect.runSync(chatActions.pinProvider('chat', null))
  expect(pins).toEqual({ other: 'key-row' })
  expect(events.at(-1)).toEqual([
    'ai_chat_provider_pinned',
    { kind: null, pinned: false },
  ])
})
