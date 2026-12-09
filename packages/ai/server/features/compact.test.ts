import { expect, test } from 'bun:test'

import type { AppUIMessage } from '../../message'
import { needsCompaction } from './compact'

const answer = (context: number): AppUIMessage => ({
  id: 'a',
  metadata: { context },
  parts: [{ text: 'ok', type: 'text' }],
  role: 'assistant',
})

const ask = (text: string): AppUIMessage => ({
  id: 'u',
  parts: [{ text, type: 'text' }],
  role: 'user',
})

test('a chat whose last answer read more than Compact at compacts, however short its stored text', () => {
  expect(
    needsCompaction([ask('hi'), answer(60_000), ask('next')], 50_000)
  ).toBe(true)
})

test('a chat whose last answer read less than Compact at waits, however long its stored text looks', () => {
  expect(
    needsCompaction(
      [ask('x'.repeat(400_000)), answer(40_000), ask('next')],
      50_000
    )
  ).toBe(false)
})

test('messages after the last answer count on top of what it read', () => {
  expect(
    needsCompaction([answer(45_000), ask('x'.repeat(40_000))], 50_000)
  ).toBe(true)
})
