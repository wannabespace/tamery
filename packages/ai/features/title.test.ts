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

test('an answer longer than a title is dropped instead of stored as one', async () => {
  answers.push('Here is how you can find the duplicate orders in your table')
  expect(
    await Effect.runPromise(
      generateChatTitle({
        key: TAMERY_ACCOUNT,
        messages: [
          {
            id: 'u',
            parts: [{ text: 'find duplicates', type: 'text' }],
            role: 'user',
          },
        ],
        telemetry: {},
      })
    )
  ).toBeNull()
})
