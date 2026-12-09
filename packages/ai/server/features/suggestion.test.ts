import { expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

const ai = await import('ai')
const prompts: string[] = []
const answers: string[] = []
mock.module('ai', () => ({
  ...ai,
  generateText: ({ prompt }: { prompt: string }) => {
    prompts.push(prompt)
    return Promise.resolve({ text: answers.shift() ?? 'Show the newest rows' })
  },
}))

const { generateNextPrompt } = await import('./suggestion')
const { CHAT_LIMITS } = await import('../../limits')
const { TAMERY_ACCOUNT } = await import('../models')

test('a huge message and answer reach the suggestion model cut to the excerpt limit', async () => {
  const huge = 'x'.repeat(CHAT_LIMITS.excerpt * 10)
  await Effect.runPromise(
    generateNextPrompt({
      key: TAMERY_ACCOUNT,
      messages: [
        { id: 'u', parts: [{ text: huge, type: 'text' }], role: 'user' },
        { id: 'a', parts: [{ text: huge, type: 'text' }], role: 'assistant' },
      ],
      telemetry: {},
    })
  )
  expect(prompts[0]?.length).toBeLessThan(CHAT_LIMITS.excerpt * 2 + 200)
})

test('a suggestion that starts with ! is dropped, never offered as a statement to run', async () => {
  answers.push('!DROP TABLE users')
  expect(
    await Effect.runPromise(
      generateNextPrompt({
        key: TAMERY_ACCOUNT,
        messages: [
          {
            id: 'u',
            parts: [{ text: 'count users', type: 'text' }],
            role: 'user',
          },
          {
            id: 'a',
            parts: [{ text: '42 users', type: 'text' }],
            role: 'assistant',
          },
        ],
        telemetry: {},
      })
    )
  ).toBeNull()
})
