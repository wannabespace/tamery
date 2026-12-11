import { expect, test } from 'bun:test'

import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { MissingPermission } from '@tamery/shared/errors/permissions'

import {
  getChatBlock,
  getChatWriters,
  getProviderChoices,
  isChatBlockError,
} from './access'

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

const claude = { provider: 'Claude' }
const claudeCode = row({
  agentId: 'claude',
  family: 'Claude',
  id: 'claude-code',
  kind: 'agent',
  name: 'Claude Code',
})

test('a model with fewer than two providers offers no choice', () => {
  expect(getProviderChoices([], claude, null, undefined)).toEqual([])
  expect(
    getProviderChoices([row({ kind: 'endpoint' })], claude, null, undefined)
  ).toEqual([])
  expect(getProviderChoices([tamery(null)], claude, null, undefined)).toEqual(
    []
  )
  expect(
    getProviderChoices(
      [tamery(null), row({ kind: 'openai' })],
      claude,
      null,
      undefined
    )
  ).toEqual([])
})

test('every provider that can answer the model is a choice, in the user order, failed keys included', () => {
  const key = row({ id: 'key', kind: 'claude', status: 'limited' })
  const credits = { ...tamery(null), id: 'credits' }
  expect(getProviderChoices([key, credits], claude, null, undefined)).toEqual([
    key,
    credits,
  ])
  expect(
    getProviderChoices(
      [key, row({ enabled: false, kind: 'openrouter' }), tamery('needs-plan')],
      claude,
      null,
      undefined
    )
  ).toEqual([])
  expect(
    getProviderChoices([key, tamery('limited')], claude, null, undefined)
  ).toEqual([])
})

test('a pin stays a choice while it is the only provider, off or out of credits', () => {
  const key = row({ id: 'key', kind: 'claude' })
  expect(getProviderChoices([key], claude, null, key)).toEqual([key])
  const off = row({ enabled: false, id: 'off', kind: 'openrouter' })
  expect(getProviderChoices([key, off], claude, null, off)).toEqual([key, off])
  const spent = { ...tamery('limited'), id: 'spent' }
  expect(getProviderChoices([spent, key], claude, null, spent)).toEqual([
    spent,
    key,
  ])
})

test('a chat on its agent offers a choice only when another provider runs the model', () => {
  expect(
    getProviderChoices([claudeCode], claude, ['claude'], undefined)
  ).toEqual([])
  expect(
    getProviderChoices(
      [claudeCode, row({ kind: 'openai' })],
      claude,
      ['claude'],
      undefined
    )
  ).toEqual([])
  const openrouter = row({ kind: 'openrouter' })
  expect(
    getProviderChoices([claudeCode, openrouter], claude, ['claude'], undefined)
  ).toEqual([claudeCode, openrouter])
  expect(
    getProviderChoices([claudeCode, openrouter], claude, ['codex'], undefined)
  ).toEqual([])
})

test('the block names what is missing from the Tamery row', () => {
  expect(getChatBlock([tamery('needs-plan')])).toBe('needs-plan')
  expect(getChatBlock([tamery('limited')])).toBe('spent')
  expect(getChatBlock([{ ...tamery(null), enabled: false }])).toBe('off')
  expect(getChatBlock([{ ...tamery('limited'), enabled: false }])).toBe('off')
})

test('an unreachable agent blocks the chat as offline only above every other provider', () => {
  const agent = row({ agentId: 'claude', kind: 'agent' })
  expect(getChatBlock([agent, tamery('needs-plan')], [])).toBe('offline')
  expect(getChatBlock([agent, tamery('needs-plan')], ['claude'])).toBe(
    'needs-plan'
  )
  expect(getChatBlock([agent, tamery('needs-plan')])).toBe('needs-plan')
  expect(getChatBlock([tamery('limited'), agent], [])).toBe('spent')
  expect(getChatBlock([tamery('needs-plan'), agent], [])).toBe('needs-plan')
})

test('a refused chat, a spent budget and no provider block the chat; other errors do not', () => {
  expect(isChatBlockError(MissingPermission.of('ai.chat.use'))).toBe(true)
  expect(isChatBlockError(new AiBudgetSpent())).toBe(true)
  expect(isChatBlockError(new NoAiProvider())).toBe(true)
  expect(isChatBlockError(new ModelUnavailable())).toBe(false)
  expect(isChatBlockError(new Error('network'))).toBe(false)
})
