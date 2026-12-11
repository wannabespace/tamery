import { expect, test } from 'bun:test'

import type { AppMessagePart } from '@tamery/ai/message'

import { getTurnSound } from './turn-sound'

const text: AppMessagePart = { text: 'Done.', type: 'text' }
const execute = (statement: string): AppMessagePart => ({
  input: { connectionId: 'c', resource: null, statement },
  state: 'input-available',
  toolCallId: 'e',
  type: 'tool-execute',
})
const askUser: AppMessagePart = {
  input: { questions: [{ options: [], question: 'Which table?' }] },
  state: 'input-available',
  toolCallId: 'q',
  type: 'tool-ask_user',
}
const mcpCall: AppMessagePart = {
  input: {},
  state: 'input-available',
  toolCallId: 'm',
  toolName: 'mcp__linear__create_issue',
  type: 'dynamic-tool',
}
const agentTool: AppMessagePart = {
  input: {},
  output: {},
  providerExecuted: true,
  state: 'output-available',
  toolCallId: 'a',
  toolName: 'read',
  type: 'dynamic-tool',
}
const clientTool: AppMessagePart = {
  input: {},
  output: {},
  state: 'output-available',
  toolCallId: 'l',
  toolName: 'list_tables',
  type: 'dynamic-tool',
}

const sound = (
  parts: AppMessagePart[],
  {
    approvalMode = 'ask',
    isAbort = false,
    isError = false,
    isSubagent = false,
  }: Partial<Parameters<typeof getTurnSound>[0]> = {}
) =>
  getTurnSound({
    approvalMode,
    isAbort,
    isError,
    isSubagent,
    message: { id: 'a', parts, role: 'assistant' },
  })

test('a finished answer chimes, a failed one errors, a stop is silent', () => {
  expect(sound([text])).toBe('success')
  expect(sound([text], { isError: true })).toBe('error')
  expect(sound([text], { isAbort: true })).toBeNull()
})

test('a step that hands its tool results back to the model is silent', () => {
  expect(sound([{ type: 'step-start' }, clientTool])).toBeNull()
})

test("an agent's own tools and plan end its turn like plain text", () => {
  expect(sound([{ type: 'step-start' }, agentTool, text])).toBe('success')
  expect(sound([{ type: 'step-start' }, agentTool])).toBe('success')
})

test('a question for the user notifies, a call waiting for Run or Allow warns', () => {
  expect(sound([askUser, execute('delete')])).toBe('notification')
  expect(sound([mcpCall])).toBe('warning')
  expect(sound([execute('delete')])).toBe('warning')
})

test('in Auto a change is left to the judge unless it uses safe storage', () => {
  expect(sound([execute('delete')], { approvalMode: 'auto' })).toBeNull()
  expect(
    sound([execute('INSERT INTO t VALUES ({{safe:Card}})')], {
      approvalMode: 'auto',
    })
  ).toBe('warning')
  expect(sound([mcpCall], { approvalMode: 'auto' })).toBe('warning')
})

test('a subagent sounds only when it fails or waits for the user', () => {
  expect(sound([text], { isSubagent: true })).toBeNull()
  expect(sound([text], { isError: true, isSubagent: true })).toBe('error')
  expect(sound([execute('delete')], { isSubagent: true })).toBe('warning')
})
