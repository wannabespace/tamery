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

const { generateChatTitle, titleFromPrompt } = await import('./title')
const { CHAT_LIMITS } = await import('../../limits')
const { TAMERY_ACCOUNT } = await import('../models')

const titleFor = (prompt: string) =>
  Effect.runPromise(
    generateChatTitle({ key: TAMERY_ACCOUNT, prompt, telemetry: {} })
  )

test('a huge first message reaches the title model cut to the excerpt limit', async () => {
  await titleFor('x'.repeat(CHAT_LIMITS.excerpt * 10))
  expect(prompts[0]?.length).toBeLessThan(CHAT_LIMITS.excerpt + 100)
})

test('an answer longer than a title or empty is no title', async () => {
  answers.push('Here is how you can find the duplicate orders in your table')
  expect(await titleFor('find duplicates')).toBeNull()
  answers.push('  ')
  expect(await titleFor('find duplicates')).toBeNull()
})

test('a fitting answer is the title', async () => {
  answers.push('Duplicate orders')
  expect(await titleFor('find duplicates')).toBe('Duplicate orders')
})

test('a long message is named by its words cut at a word, at most 30 characters', () => {
  expect(
    titleFromPrompt('show me every order\nthat was paid twice last month')
  ).toBe('Show me every order that was…')
  expect(titleFromPrompt('a'.repeat(30))).toBe(`A${'a'.repeat(29)}`)
  expect(titleFromPrompt('a'.repeat(31))).toBe(`A${'a'.repeat(28)}…`)
})

test('a cut counts what the user sees: no emoji is split and an uppercase that grows still fits', () => {
  const emoji = titleFromPrompt('👨‍👩‍👧'.repeat(40))
  expect(emoji).toBe(`${'👨‍👩‍👧'.repeat(29)}…`)
  expect(emoji.isWellFormed()).toBe(true)
  expect([
    ...new Intl.Segmenter().segment(titleFromPrompt(`ß${'s'.repeat(40)}`)),
  ]).toHaveLength(30)
  expect(titleFromPrompt(`ß${'s'.repeat(28)}`)).toBe(`SS${'s'.repeat(28)}`)
})
