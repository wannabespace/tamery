import { expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import { getPendingCalls, isTurnStopped } from './pending-calls'

const asked = (stopped?: boolean): AppUIMessage => ({
  id: 'asked',
  metadata: stopped ? { stopped } : undefined,
  parts: [{ text: 'Count orders', type: 'text' }],
  role: 'user',
})
const step = (capped?: boolean): AppUIMessage => ({
  id: 'step',
  metadata: capped ? { capped } : undefined,
  parts: [
    {
      input: { connectionId: 'c', resource: null, statement: 'select 1' },
      state: 'input-available',
      toolCallId: 'read',
      type: 'tool-query',
    },
    {
      input: { connectionId: 'c', resource: null, statement: 'delete from t' },
      state: 'input-available',
      toolCallId: 'write',
      type: 'tool-execute',
    },
    {
      input: { connectionId: 'c', resource: null, statement: 'select 2' },
      state: 'input-available',
      toolCallId: 'held',
      type: 'tool-query',
    },
  ],
  role: 'assistant',
})
const pending = (
  transcript: AppUIMessage[],
  options: { isStopped?: boolean; status?: string } = {}
) => {
  const { orphaned, unreachable } = getPendingCalls({
    held: { held: 'Open the desktop app.' },
    isDecided: () => false,
    isStopped: options.isStopped ?? false,
    status: options.status ?? 'ready',
    transcript,
  })
  return {
    orphaned: orphaned.map(({ toolCallId }) => toolCallId),
    unreachable: unreachable.map(({ toolCallId }) => toolCallId),
  }
}

test('a turn is stopped by this window or by the stop its question carries', () => {
  expect(isTurnStopped([], true)).toBe(false)
  expect(isTurnStopped([asked()], true)).toBe(true)
  expect(isTurnStopped([asked(true)], false)).toBe(true)
  expect(isTurnStopped([asked()], false)).toBe(false)
})

test('a ready turn takes over its unanswered reads, never a call that waits for the user', () => {
  expect(pending([asked(), step()])).toEqual({
    orphaned: ['read'],
    unreachable: ['held'],
  })
})

test('nothing is taken over while the turn streams, and nothing is pending once stopped or capped', () => {
  expect(pending([asked(), step()], { status: 'streaming' })).toEqual({
    orphaned: [],
    unreachable: ['held'],
  })
  expect(pending([asked(), step()], { isStopped: true })).toEqual({
    orphaned: [],
    unreachable: [],
  })
  expect(pending([asked(), step(true)])).toEqual({
    orphaned: [],
    unreachable: [],
  })
})
