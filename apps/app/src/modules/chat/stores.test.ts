import { beforeEach, expect, test } from 'bun:test'

const items = new Map<string, string>()
Object.assign(globalThis, {
  window: {
    dispatchEvent: () => true,
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => items.delete(key),
      setItem: (key: string, value: string) => items.set(key, value),
    },
  },
})

const { chatModelOptionsValue, chatModelValue, recentChatModelsValue } =
  await import('./stores')

beforeEach(() => items.clear())

test('moves a saved pick of a removed model to its successor', () => {
  items.set('chat-model', JSON.stringify('openai/gpt-6.1-sol'))
  expect(chatModelValue.get()).toBe('openai/gpt-6.2-sol')
})

test('falls back to Auto for an unknown saved pick', () => {
  items.set('chat-model', JSON.stringify('acme/gone'))
  expect(chatModelValue.get()).toBe('auto')
})

test('moves recents and options of a removed model to its successor', () => {
  items.set(
    'chat-recent-models',
    JSON.stringify(['qwen/qwen3.8-max-0902', 'qwen/qwen4-max', 'x-ai/grok-4.7'])
  )
  items.set(
    'chat-model-options',
    JSON.stringify({
      'openai/gpt-6.1-sol': { effort: 'high' },
      'openai/gpt-6.1-sol-pro': { effort: 'max' },
      'openai/gpt-6.2-sol-pro': { effort: 'low' },
    })
  )
  expect(recentChatModelsValue.get()).toEqual([
    'qwen/qwen4-max',
    'x-ai/grok-4.7',
  ])
  expect(chatModelOptionsValue.get()).toMatchObject({
    'openai/gpt-6.2-sol': { effort: 'high' },
    'openai/gpt-6.2-sol-pro': { effort: 'low' },
  })
})
