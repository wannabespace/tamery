import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import type { AgentCallInput } from '@tamery/shared/ai/agent-activity'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { TestClock } from 'effect/testing'

let dir = ''
let stored: unknown = []
let failWrites = false
const writes: unknown[] = []
const sent: string[] = []

mock.module('../keys/private-store', () => ({
  createPrivateStore: () => ({
    get: () => stored,
    path: path.join(dir, 'agent-activity.json'),
    set: (_key: string, value: unknown) => {
      if (failWrites) {
        throw new Error('EACCES: permission denied')
      }
      writes.push(value)
      stored = value
    },
  }),
}))
mock.module('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [
      { webContents: { send: (channel: string) => sent.push(channel) } },
    ],
  },
}))

const { AgentActivity } = await import('./agent-activity')

const input: AgentCallInput = {
  connection: { id: 'c1', label: 'prod', name: 'Shop', type: null },
  detail: null,
  durationMs: 4,
  error: null,
  resource: null,
  rows: { count: 1, more: false },
  statement: 'select 1',
  tool: 'query',
}

const open = () =>
  ManagedRuntime.make(
    AgentActivity.layer.pipe(Layer.provideMerge(TestClock.layer()))
  )

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'agent-activity-'))
  stored = []
  failWrites = false
  writes.length = 0
  sent.length = 0
})

afterEach(() => {
  rmSync(dir, { force: true, recursive: true })
})

test('the chat records under Tamery AI whatever agent the window names', async () => {
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  await runtime.runPromise(
    activity.record({
      ...input,
      agent: 'claude-code',
      at: Date.now() + 1e9,
      id: 'forged',
      rowsData: [['alice@example.com']],
      source: 'mcp',
    })
  )
  const [call] = await runtime.runPromise(activity.list)
  expect(call).toMatchObject({ agent: 'Tamery AI', source: 'chat' })
  expect(call?.id).not.toBe('forged')
  expect(call?.at).toBeLessThan(Date.now() + 1e6)
  expect(call).not.toHaveProperty('rowsData')
  await runtime.dispose()
})

test('a malformed call from the window is refused and never stored', async () => {
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  const refused = await runtime.runPromiseExit(
    activity.record({ ...input, durationMs: undefined, tool: 'drop_table' })
  )
  expect(refused._tag).toBe('Failure')
  expect(await runtime.runPromise(activity.list)).toEqual([])
  await runtime.dispose()
})

test('keeps the newest 500 calls, newest first, and writes them once per batch', async () => {
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  await runtime.runPromise(
    Effect.forEach(
      Array.from({ length: 501 }, (_, index) => index),
      (index) =>
        activity.recordMcp({ ...input, detail: String(index) }, 'cursor')
    )
  )
  const calls = await runtime.runPromise(activity.list)
  expect(calls).toHaveLength(500)
  expect(calls[0]).toMatchObject({
    agent: 'cursor',
    detail: '500',
    source: 'mcp',
  })
  expect(calls.at(-1)?.detail).toBe('1')
  expect(writes).toHaveLength(0)
  await runtime.runPromise(TestClock.adjust('1 second'))
  expect(writes).toHaveLength(1)
  expect(sent).toEqual(['agentActivity.changed'])
  await runtime.dispose()
})

test('a pending batch is written on quit', async () => {
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  await runtime.runPromise(activity.recordMcp(input, 'cursor'))
  await runtime.dispose()
  expect(writes).toHaveLength(1)
})

test('a failed write never fails the agent call', async () => {
  failWrites = true
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  await runtime.runPromise(activity.recordMcp(input, 'cursor'))
  await runtime.runPromise(TestClock.adjust('1 second'))
  expect(await runtime.runPromise(activity.list)).toHaveLength(1)
  await runtime.dispose()
})

test('Clear empties the file and reports a write it could not make', async () => {
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  await runtime.runPromise(activity.recordMcp(input, 'cursor'))
  await runtime.runPromise(activity.clear)
  expect(stored).toEqual([])
  expect(await runtime.runPromise(activity.list)).toEqual([])
  failWrites = true
  await expect(runtime.runPromise(activity.clear)).rejects.toThrow(
    'permission denied'
  )
  await runtime.dispose()
})

test('a damaged log loads as empty instead of stopping the app', async () => {
  stored = null
  const runtime = open()
  const activity = await runtime.runPromise(AgentActivity)
  expect(await runtime.runPromise(activity.list)).toEqual([])
  await runtime.dispose()
})

test('deletes the old MCP log that Clear never reached', async () => {
  const legacy = path.join(dir, 'mcp-log.json')
  writeFileSync(legacy, '{"calls":[{"query":"select * from users"}]}')
  const runtime = open()
  await runtime.runPromise(AgentActivity)
  expect(existsSync(legacy)).toBe(false)
  await runtime.dispose()
})
