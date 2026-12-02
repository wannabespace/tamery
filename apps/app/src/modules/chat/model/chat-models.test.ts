import { expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

const storeOf = <T>(initial: T) => {
  const store = { value: initial }
  return {
    get: () => store.value,
    set: (update: (previous: T) => T) => {
      store.value = update(store.value)
    },
  }
}
const chatModelValue = storeOf('anthropic/claude-opus-5.5')
const recentChatModelsValue = storeOf([
  'openai/gpt-6.2-sol',
  'openai/gpt-sol',
  'openai/gpt-6-retired',
])
const chatModelOptionsValue = storeOf<Record<string, object>>({
  'anthropic/claude-opus-5.5': { fast: true },
  'openai/gpt-6-retired': { effort: 'high' },
})
mock.module('../stores', () => ({
  chatModelOptionsValue,
  chatModelValue,
  recentChatModelsValue,
}))
mock.module('~/lib/orpc', () => ({ orpc: {} }))
mock.module('../agent/agents', () => ({ agentsQuery: {} }))

const { migrateStoredPicks } = await import('./chat-models')

const models = [
  { id: 'anthropic/claude-opus-5.5', series: 'anthropic/claude-opus' },
  { id: 'openai/gpt-6.2-sol', series: 'openai/gpt-sol' },
]

test('a saved model id moves to its series, and Recent and options drop what no series matches', () => {
  Effect.runSync(migrateStoredPicks(models))

  expect(chatModelValue.get()).toBe('anthropic/claude-opus')
  expect(recentChatModelsValue.get()).toEqual(['openai/gpt-sol'])
  expect(chatModelOptionsValue.get()).toEqual({
    'anthropic/claude-opus': { fast: true },
  })
})

test('a pick no series matches stays, so the menu reads Model unavailable', () => {
  chatModelValue.set(() => 'openai/gpt-6-retired')
  Effect.runSync(migrateStoredPicks(models))

  expect(chatModelValue.get()).toBe('openai/gpt-6-retired')
})
