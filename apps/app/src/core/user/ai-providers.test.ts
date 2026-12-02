import { expect, mock, test } from 'bun:test'

import { ORPCError } from '@orpc/client'

mock.module('~/lib/auth', () => ({ useIsSignedIn: () => true }))
mock.module('~/lib/orpc', () => ({
  orpc: { account: { aiProviders: { list: { queryOptions: () => ({}) } } } },
}))

const { getChatBlock, getChatWriters, getProviderChoices, isChatBlockError } =
  await import('./ai-providers')

type Row = Parameters<typeof getChatWriters>[0][number]

const row = (overrides: Partial<Row>) =>
  ({
    agentId: null,
    enabled: true,
    kind: 'openai',
    name: null,
    status: null,
    ...overrides,
  }) as Row

const tamery = (status: Row['status']) => row({ kind: 'tamery', status })

test('Tamery credits answer while the server says they pay', () => {
  expect(getChatWriters([tamery(null)], null)).toHaveLength(1)
  expect(getChatWriters([tamery('limited')], null)).toEqual([])
  expect(getChatWriters([tamery('needs-plan')], null)).toEqual([])
})

test('a provider that is off never answers', () => {
  expect(
    getChatWriters([row({ enabled: false }), tamery('needs-plan')], null)
  ).toEqual([])
})

test('a key or endpoint whose last call failed still counts', () => {
  const failed = row({ status: 'invalid' })
  expect(
    getChatWriters([failed, row({ kind: 'endpoint' })], null)
  ).toHaveLength(2)
})

test('an agent answers only in the desktop app on its own computer', () => {
  const agent = row({ agentId: 'claude', kind: 'agent', name: 'Claude' })
  expect(getChatWriters([agent], null)).toEqual([])
  expect(getChatWriters([agent], ['codex'])).toEqual([])
  expect(getChatWriters([agent], ['claude'])).toEqual([agent])
})

const claude = { provider: 'Anthropic' }
const claudeCode = row({
  agentId: 'claude',
  family: 'Anthropic',
  id: 'claude-code',
  kind: 'agent',
  name: 'Claude Code',
})

test('a model with fewer than two providers offers no choice', () => {
  expect(getProviderChoices([], claude, null)).toEqual([])
  expect(getProviderChoices([row({ kind: 'endpoint' })], claude, null)).toEqual(
    []
  )
  expect(getProviderChoices([tamery(null)], claude, null)).toEqual([])
  expect(
    getProviderChoices([tamery(null), row({ kind: 'openai' })], claude, null)
  ).toEqual([])
})

test('every provider running the model is a choice, in the user order, failed ones included', () => {
  const key = row({ id: 'key', kind: 'anthropic', status: 'limited' })
  const credits = { ...tamery(null), id: 'credits' }
  expect(getProviderChoices([key, credits], claude, null)).toEqual([
    key,
    credits,
  ])
  expect(
    getProviderChoices(
      [key, row({ enabled: false, kind: 'openrouter' }), tamery('needs-plan')],
      claude,
      null
    )
  ).toEqual([])
})

test('a chat on its agent offers a choice only when another provider runs the model', () => {
  expect(getProviderChoices([claudeCode], claude, ['claude'])).toEqual([])
  expect(
    getProviderChoices([claudeCode, row({ kind: 'openai' })], claude, [
      'claude',
    ])
  ).toEqual([])
  const openrouter = row({ kind: 'openrouter' })
  expect(
    getProviderChoices([claudeCode, openrouter], claude, ['claude'])
  ).toEqual([claudeCode, openrouter])
  expect(
    getProviderChoices([claudeCode, openrouter], claude, ['codex'])
  ).toEqual([])
})

test('the block names what is missing from the Tamery row', () => {
  expect(getChatBlock([tamery('needs-plan')])).toBe('needs-plan')
  expect(getChatBlock([tamery('limited')])).toBe('spent')
  expect(getChatBlock([{ ...tamery(null), enabled: false }])).toBe('off')
  expect(getChatBlock([{ ...tamery('limited'), enabled: false }])).toBe('off')
})

test('a refused chat, a spent budget and no provider block the chat; other errors do not', () => {
  expect(isChatBlockError(new ORPCError('FORBIDDEN'))).toBe(true)
  expect(isChatBlockError(new ORPCError('AI_BUDGET_SPENT'))).toBe(true)
  expect(isChatBlockError(new ORPCError('NO_AI_PROVIDER'))).toBe(true)
  expect(isChatBlockError(new ORPCError('MODEL_UNAVAILABLE'))).toBe(false)
  expect(isChatBlockError(new Error('network'))).toBe(false)
})
