import { expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import { getProviderSwitches } from './provider-switch'

const claudeCode = {
  id: 'claude-code',
  kind: 'agent',
  name: 'Claude Code',
} as const
const openRouter = {
  id: 'openrouter',
  kind: 'openrouter',
  name: 'OpenRouter',
} as const

const switchedFrom = (to: string, from: string) => [
  'Switched to ',
  { name: to },
  ' from ',
  { name: from },
]

const asked = (id: string): AppUIMessage => ({ id, parts: [], role: 'user' })
const answered = (
  id: string,
  metadata: AppUIMessage['metadata']
): AppUIMessage => ({ id, metadata, parts: [], role: 'assistant' })

test('the first answer and answers by the same provider say nothing', () => {
  expect(
    getProviderSwitches([
      asked('q1'),
      answered('a1', { provider: claudeCode }),
      asked('q2'),
      answered('a2', { provider: claudeCode }),
    ])
  ).toEqual(new Map())
})

test('another provider row of the same name, such as Claude Code on another device, says nothing', () => {
  expect(
    getProviderSwitches([
      answered('a1', { provider: claudeCode }),
      answered('a2', { provider: { ...claudeCode, id: 'claude-code-2' } }),
    ])
  ).toEqual(new Map())
})

test('an answer by another provider than the one before names both, as after a pin or a reorder', () => {
  expect(
    getProviderSwitches([
      answered('a1', { provider: claudeCode }),
      asked('q2'),
      answered('a2', { provider: openRouter }),
      answered('a3', { provider: openRouter }),
    ])
  ).toEqual(new Map([['a2', switchedFrom('OpenRouter', 'Claude Code')]]))
})

test('a fallback names the provider that took over and why each before it failed, even on the first answer', () => {
  expect(
    getProviderSwitches([
      asked('q1'),
      answered('a1', {
        failedProviders: [
          { ...claudeCode, status: 'limited' },
          { id: 'codex', kind: 'agent', name: 'Codex', status: 'invalid' },
          {
            id: 'claude',
            kind: 'claude',
            name: 'Claude',
            status: 'invalid',
          },
          {
            id: 'endpoint',
            kind: 'endpoint',
            name: 'Custom endpoint',
            status: null,
          },
        ],
        provider: openRouter,
      }),
    ])
  ).toEqual(
    new Map([
      [
        'a1',
        [
          'Switched to ',
          { name: 'OpenRouter' },
          ': ',
          { name: 'Claude Code' },
          ' hit its limit',
          ', ',
          { name: 'Codex' },
          ' isn’t signed in',
          ', ',
          { name: 'Claude' },
          ' key stopped working',
          ', ',
          { name: 'Custom endpoint' },
          ' couldn’t answer',
        ],
      ],
    ])
  )
})

test('an answer with no provider, such as a stopped one, neither switches nor resets the one before', () => {
  expect(
    getProviderSwitches([
      answered('a1', { provider: claudeCode }),
      answered('a2', {}),
      answered('a3', { provider: openRouter }),
    ])
  ).toEqual(new Map([['a3', switchedFrom('OpenRouter', 'Claude Code')]]))
})

test('a provider that failed partway through its own answer is no switch', () => {
  expect(
    getProviderSwitches([
      {
        id: 'partial',
        metadata: {
          failedProviders: [{ ...claudeCode, status: 'limited' }],
          provider: claudeCode,
        },
        parts: [],
        role: 'assistant',
      },
    ]).size
  ).toBe(0)
})
