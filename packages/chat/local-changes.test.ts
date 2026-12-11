import { expect, mock, test } from 'bun:test'

import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { ApiClient } from '@tamery/api-contract/client'
import { Effect } from 'effect'

import type { ToolCallClaims } from './claims'
import type { LocalChange } from './local-changes'
import { createLocalChanges, DECLINED_CHANGES } from './local-changes'
import type { ChatToolRuns } from './tool-runs'

let mode: 'ask' | 'auto' = 'ask'
let lost = new Set<string>()
const decided = new Set<string>()
const judged: string[] = []
const run = mock(() => Effect.succeed({ saved: true }))
let judge = (_change: LocalChange) =>
  Effect.succeed({ autoRun: true, judge: 'fallback' as const })

const claims = {
  claim: (_chatId: string, toolCallId: string) =>
    Effect.succeed(!lost.has(toolCallId)),
  decide: (_chat: unknown, toolCallId: string) =>
    !decided.has(toolCallId) && !!decided.add(toolCallId),
  isDecided: (toolCallId: string) => decided.has(toolCallId),
} as unknown as ToolCallClaims
let turn = new AbortController()
const stopped: string[] = []
const toolRuns = {
  isStopped: () => false,
  signal: () => turn.signal,
} as unknown as ChatToolRuns<never>

const localChanges = createLocalChanges({
  approvalMode: () => mode,
  capture: () => {},
  claims,
  files: {
    judge: (change) =>
      Effect.suspend(() => {
        judged.push(change.toolCallId)
        return judge(change)
      }),
    run,
    stop: (change) =>
      Effect.sync(() => {
        stopped.push(change.toolCallId)
      }),
  },
  toolRuns,
})

const open = (toolCallId: string) => {
  const answers: unknown[] = []
  const chat = {
    addToolOutput: (output: unknown) => {
      answers.push(output)
      return Promise.resolve()
    },
    id: 'chat',
  } as unknown as Chat<AppUIMessage>
  const decision = {
    change: {
      input: { newText: 'b', oldText: 'a', path: 'a.sql' },
      toolCallId,
      toolName: 'edit_file',
    } as LocalChange,
    chat,
    connectionResourceId: 'resource',
    transcript: [],
  }
  return { answers, decision }
}

const runEffect = <A>(effect: Effect.Effect<A, never, ApiClient>) =>
  Effect.runPromise(Effect.provideService(effect, ApiClient, {} as never))

const decide = (
  decision: ReturnType<typeof open>['decision'],
  approved: boolean
) => runEffect(localChanges.decide({ ...decision, approved }))

test('a declined change runs nothing, and a later Run on it neither', async () => {
  run.mockClear()
  const { answers, decision } = open('declined')
  await decide(decision, false)
  await decide(decision, true)
  expect(run).not.toHaveBeenCalled()
  expect(answers).toEqual([
    {
      errorText: DECLINED_CHANGES.edit_file,
      state: 'output-error',
      tool: 'edit_file',
      toolCallId: 'declined',
    },
  ])
})

test('Run twice at once runs the change once and answers with its output', async () => {
  run.mockClear()
  const { answers, decision } = open('approved')
  await Promise.all([decide(decision, true), decide(decision, true)])
  expect(run).toHaveBeenCalledTimes(1)
  expect(answers).toEqual([
    { output: { saved: true }, tool: 'edit_file', toolCallId: 'approved' },
  ])
})

test('a change another window claimed runs nothing here', async () => {
  run.mockClear()
  lost = new Set(['elsewhere'])
  const { answers, decision } = open('elsewhere')
  await decide(decision, true)
  expect(run).not.toHaveBeenCalled()
  expect(answers).toEqual([])
  lost = new Set()
})

test('Auto runs a change only on a passing verdict, once', async () => {
  run.mockClear()
  mode = 'auto'
  judge = () => Effect.succeed({ autoRun: false, judge: 'fallback' })
  await runEffect(localChanges.autoApprove(open('unsure').decision))
  expect(run).not.toHaveBeenCalled()
  judge = () => Effect.succeed({ autoRun: true, judge: 'fallback' })
  const { decision } = open('wanted')
  await Promise.all([
    runEffect(localChanges.autoApprove(decision)),
    runEffect(localChanges.autoApprove(decision)),
  ])
  expect(run).toHaveBeenCalledTimes(1)
  mode = 'ask'
})

test('a verdict landing after a switch to Ask waits for Run', async () => {
  run.mockClear()
  mode = 'auto'
  judge = () =>
    Effect.sync(() => {
      mode = 'ask'
      return { autoRun: true, judge: 'fallback' as const }
    })
  await runEffect(localChanges.autoApprove(open('switched').decision))
  expect(run).not.toHaveBeenCalled()
  expect(decided.has('switched')).toBe(false)
  expect(stopped).toContain('switched')
})

test('Stop ends a running command in main and answers with what it printed', async () => {
  const printed = Promise.withResolvers<unknown>()
  run.mockImplementationOnce((() =>
    Effect.promise(() => printed.promise)) as never)
  const { answers, decision } = open('command')
  const deciding = decide(
    {
      ...decision,
      change: {
        input: { command: 'npm test' },
        toolCallId: 'command',
        toolName: 'run_command',
      },
    },
    true
  )
  await Bun.sleep(5)
  turn.abort()
  turn = new AbortController()
  expect(stopped).toContain('command')
  printed.resolve({
    exitCode: null,
    output: 'ran 3 tests',
    stoppedBy: 'user',
    truncated: false,
  })
  await deciding
  expect(answers).toEqual([
    {
      output: {
        exitCode: null,
        output: 'ran 3 tests',
        stoppedBy: 'user',
        truncated: false,
      },
      tool: 'run_command',
      toolCallId: 'command',
    },
  ])
})

test('Ask mode never asks the judge', async () => {
  judged.length = 0
  await runEffect(localChanges.autoApprove(open('asked').decision))
  expect(judged).toEqual([])
})
