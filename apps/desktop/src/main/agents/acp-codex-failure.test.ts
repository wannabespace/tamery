import { expect, test } from 'bun:test'

import type { SessionUpdate } from '@agentclientprotocol/sdk'

import { getCodexFailure } from './acp-codex-failure'

const codex = { preset: 'codex' }
const text = (said: string, messageId?: string): SessionUpdate => ({
  content: { text: said, type: 'text' },
  messageId,
  sessionUpdate: 'agent_message_chunk',
})
const ERROR = 'stream disconnected before completion\n\n'
const failed = { last: text(ERROR), sawMessageId: true }

test("Codex's error after its answer began is a failure, not an answer", () => {
  expect(getCodexFailure(codex, 'Hi', failed)).toBe(
    'stream disconnected before completion'
  )
})

test('an answer, a notice, a command, an adapter that sends no ids and another agent are no failure', () => {
  expect(
    getCodexFailure(codex, 'Hi', { ...failed, last: text('Done', 'item-1') })
  ).toBeNull()
  expect(
    getCodexFailure(codex, 'Hi', {
      ...failed,
      last: text('Warning: slow disk\n\n'),
    })
  ).toBeNull()
  expect(
    getCodexFailure(codex, '/status', { ...failed, last: text('**Model:**') })
  ).toBeNull()
  expect(
    getCodexFailure(codex, 'Hi', { ...failed, sawMessageId: false })
  ).toBeNull()
  expect(getCodexFailure({}, 'Hi', failed)).toBeNull()
  expect(getCodexFailure(codex, 'Hi', { ...failed, last: null })).toBeNull()
})
