import { expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import { getChatStatus } from './chat-status'

const answer: AppUIMessage = {
  id: 'a',
  parts: [{ text: 'Done.', type: 'text' }],
  role: 'assistant',
}
const asked: AppUIMessage = {
  id: 'u',
  parts: [{ text: 'Count orders', type: 'text' }],
  role: 'user',
}
const pending: AppUIMessage = {
  ...answer,
  parts: [
    {
      input: { connectionId: 'c', resource: null, statement: 'delete' },
      state: 'input-available',
      toolCallId: 't',
      type: 'tool-execute',
    },
  ],
}

const status = (
  last: AppUIMessage | null,
  { errored = false, running = false } = {}
) => getChatStatus({ errored, messages: last ? [last] : [], running })

test('a live turn is running whatever the transcript says', () => {
  expect(status(asked, { running: true })).toBe('running')
  expect(status(pending, { running: true })).toBe('running')
})

test('a change or question left for the user is waiting', () => {
  expect(status(pending)).toBe('waiting')
})

test('an MCP call left for Run is waiting, an agent step never', () => {
  const call = {
    input: {},
    state: 'input-available',
    toolCallId: 'm',
    type: 'dynamic-tool',
  } as const
  expect(
    status({
      ...answer,
      parts: [{ ...call, toolName: 'mcp__0a1b2c3d__search_issues' }],
    })
  ).toBe('waiting')
  expect(
    status({
      ...answer,
      parts: [{ ...call, providerExecuted: true, toolName: 'execute' }],
    })
  ).toBe('done')
})

test('a question with no answer and no live turn failed', () => {
  expect(status(asked)).toBe('failed')
  expect(status(answer, { errored: true })).toBe('failed')
})

test('a stopped turn is stopped, an answered one done', () => {
  expect(status({ ...asked, metadata: { stopped: true } })).toBe('stopped')
  expect(status(answer)).toBe('done')
  expect(status(null)).toBe('done')
})

test('a turn stopped after the answer began is stopped, not done or waiting', () => {
  const stopped = { ...asked, metadata: { stopped: true } }
  const of = (last: AppUIMessage) =>
    getChatStatus({ errored: false, messages: [stopped, last], running: false })
  expect(of(answer)).toBe('stopped')
  expect(of(pending)).toBe('stopped')
})
