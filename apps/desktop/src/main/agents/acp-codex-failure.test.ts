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

test.each([
  'Warning: Falling back from WebSockets to HTTPS transport. stream closed\n\n',
  'Config warning: Unknown key\n\nfoo in config.toml\n\n',
  "*Context compacted to fit the model's context window.*\n\n",
  'PreToolUse hook blocked the tool call: rm is not allowed\n\n',
  'Stop hook stopped the turn.\n\n',
])('a Codex notice after its answer is no failure: %p', (notice) => {
  expect(
    getCodexFailure(codex, 'Hi', { ...failed, last: text(notice) })
  ).toBeNull()
})

test('an answer, a command, an adapter that sends no ids and another agent are no failure', () => {
  expect(
    getCodexFailure(codex, 'Hi', { ...failed, last: text('Done', 'item-1') })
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
