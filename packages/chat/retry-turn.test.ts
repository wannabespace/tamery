import { beforeEach, expect, test } from 'bun:test'

import type { AppUIMessage } from '@tamery/ai/message'

import { retryTurn } from './retry-turn'

const asked: AppUIMessage = {
  id: 'asked',
  metadata: { stopped: true },
  parts: [{ text: 'Add a row', type: 'text' }],
  role: 'user',
}
const ran = {
  input: { statement: 'INSERT INTO t VALUES (1)' },
  output: {},
  state: 'output-available',
  toolCallId: 'call',
  type: 'tool-execute',
} as never
const answer = (parts: AppUIMessage['parts']): AppUIMessage => ({
  id: 'answer',
  parts,
  role: 'assistant',
})

const calls: unknown[] = []
const retry = (
  live: AppUIMessage[],
  { failed = true, transcript = live } = {}
) =>
  retryTurn({
    chat: {
      messages: live,
      regenerate: () => {
        calls.push('regenerate')
        return Promise.resolve()
      },
      sendMessage: (message) => {
        calls.push(message ?? 'go on')
        return Promise.resolve()
      },
    },
    failed,
    proceed: () => calls.push('proceed'),
    transcript,
  })

beforeEach(() => {
  calls.length = 0
})

test('a turn that failed after a change ran goes on instead of running it again', async () => {
  const turn = [
    asked,
    answer([
      { type: 'step-start' },
      ran,
      { type: 'step-start' },
      { state: 'done', text: 'I added', type: 'text' },
    ]),
  ]
  await retry(turn)
  await retry([], { transcript: turn })

  const goOn = { parts: [{ text: 'Continue', type: 'text' }], role: 'user' }
  expect(calls).toMatchObject([goOn, goOn])
})

test('a step whose tools all answered is sent on as it is', async () => {
  await retry([asked, answer([{ type: 'step-start' }, ran])])

  expect(calls).toEqual(['proceed', 'go on'])
})

test('a turn that ran nothing, or one asked again on purpose, starts over', async () => {
  const text = { state: 'done', text: 'The row', type: 'text' } as const
  await retry([asked, answer([{ type: 'step-start' }, text])])
  await retry(
    [
      asked,
      answer([{ type: 'step-start' }, ran, { type: 'step-start' }, text]),
    ],
    { failed: false }
  )

  expect(calls).toEqual(['regenerate', 'regenerate'])
})

test('a question reopened without an answer is sent under its id, with no stop left on it', async () => {
  await retry([], { transcript: [asked] })

  expect(calls).toEqual([{ ...asked, metadata: {} }])
})
