import { expect, test } from 'bun:test'

import type { AiProvider } from '~/core/user/ai-providers'

import { getModelLimit } from './limited-models'

const provider = (id: string, row: object) =>
  ({ enabled: true, id, status: null, ...row }) as AiProvider
const claudeCode = provider('claude-code', { family: 'Claude', kind: 'agent' })
const openAi = provider('openai', { kind: 'openai' })
const openRouter = provider('openrouter', { kind: 'openrouter' })
const claude = { provider: 'Claude' }
const gpt = { provider: 'OpenAI' }

test('a model only a provider at its limit runs cannot answer', () => {
  expect(getModelLimit([claudeCode, openAi], claude, ['claude-code'])).toEqual({
    answeredBy: null,
  })
})

test('one another provider runs too says which one answers', () => {
  expect(
    getModelLimit([claudeCode, openRouter], claude, ['claude-code'])
  ).toEqual({ answeredBy: openRouter })
})

test('a model the provider at its limit does not run is not touched', () => {
  expect(getModelLimit([claudeCode, openAi], gpt, ['claude-code'])).toBeNull()
  expect(getModelLimit([claudeCode, openAi], claude, [])).toBeNull()
})
