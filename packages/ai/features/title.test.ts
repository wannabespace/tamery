import { expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

const ai = await import('ai')
const prompts: string[] = []
const answers: string[] = []
mock.module('ai', () => ({
  ...ai,
  generateText: ({ prompt }: { prompt: string }) => {
    prompts.push(prompt)
    return Promise.resolve({ text: answers.shift() ?? 'Big paste' })
  },
}))

const { generateChatTitle } = await import('./title')
const { CHAT_LIMITS } = await import('../limits')
const { TAMERY_ACCOUNT } = await import('../models')

test('a huge first message reaches the title model cut to the excerpt limit', async () => {
  await Effect.runPromise(
    generateChatTitle({
      key: TAMERY_ACCOUNT,
      messages: [
        {
          id: 'u',
          parts: [{ text: 'x'.repeat(CHAT_LIMITS.excerpt * 10), type: 'text' }],
          role: 'user',
        },
      ],
      telemetry: {},
    })
  )
  expect(prompts[0]?.length).toBeLessThan(CHAT_LIMITS.excerpt + 100)
})

const titleFor = (text: string) =>
  Effect.runPromise(
    generateChatTitle({
      key: TAMERY_ACCOUNT,
      messages: [{ id: 'u', parts: [{ text, type: 'text' }], role: 'user' }],
      telemetry: {},
    })
  )

test('an answer longer than a title is dropped for the message’s own words', async () => {
  answers.push('Here is how you can find the duplicate orders in your table')
  expect(await titleFor('find duplicates')).toBe('Find duplicates')
})

test('an empty answer still names the chat once, from a long message cut at a word', async () => {
  answers.push('  ')
  const title = await titleFor(
    'show me every order\nthat was paid twice last month'
  )
  expect(title).toBe('Show me every order that was…')
  expect(title?.length).toBeLessThanOrEqual(30)
})

test('a fitting answer is the title', async () => {
  answers.push('Duplicate orders')
  expect(await titleFor('find duplicates')).toBe('Duplicate orders')
})
