import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

import type { AiProvider } from '~/core/user/ai-providers'

let pins: Record<string, string> = {}
const events: [string, unknown][] = []
mock.module('../stores', () => ({
  chatProviderPinsValue: {
    set: (update: (current: typeof pins) => typeof pins) => {
      pins = update(pins)
    },
  },
  setChatDraft: () => {},
}))
mock.module('~/lib/posthog', () => ({
  posthog: {
    capture: (event: string, properties: unknown) =>
      events.push([event, properties]),
  },
}))
mock.module('~/core/collections', () => ({
  getCollections: () => ({}),
  mutateOffline: () => {},
}))
mock.module('~/core/tabs/actions', () => ({ removeTabs: () => {} }))
mock.module('~/lib/last-location', () => ({ history: {} }))
mock.module('../tab', () => ({ chatTabId: (chatId: string) => chatId }))

const { chatActions } = await import('./chat-actions')

const agent = { id: 'agent-row', kind: 'agent' } as AiProvider

beforeEach(() => {
  pins = { other: 'key-row' }
  events.length = 0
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
