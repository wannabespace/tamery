import { expect, test } from 'bun:test'

import type { SessionUpdate } from '@agentclientprotocol/sdk'

import { getCodexFailure } from './acp-codex-failure'

const codex = {
  args: ['@agentclientprotocol/codex-acp@2.12.1'],
  command: 'npx',
}
const claude = {
  args: ['@agentclientprotocol/claude-agent-acp@0.113.0'],
  command: 'npx',
}
const text = (said: string, messageId?: string): SessionUpdate => ({
  content: { text: said, type: 'text' },
  messageId,
  sessionUpdate: 'agent_message_chunk',
})
const ERROR = 'stream disconnected before completion\n\n'

test("Codex's error at the end of a turn is a failure, not an answer", () => {
  expect(getCodexFailure(codex, 'Hi', text(ERROR))).toBe(
    'stream disconnected before completion'
  )
})

test('an answer, a notice, a command and another agent are no failure', () => {
  expect(getCodexFailure(codex, 'Hi', text('Done', 'item-1'))).toBeNull()
  expect(
    getCodexFailure(codex, 'Hi', text('Warning: slow disk\n\n'))
  ).toBeNull()
  expect(getCodexFailure(codex, '/status', text('**Model:** x'))).toBeNull()
  expect(getCodexFailure(claude, 'Hi', text(ERROR))).toBeNull()
  expect(getCodexFailure(codex, 'Hi', null)).toBeNull()
})
