import { beforeEach, expect, mock, test } from 'bun:test'
import os from 'node:os'

import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import type { RemoteAgentItem } from '@tamery/shared/ai/remote-agent'
import { Effect, Exit, Layer, ManagedRuntime, Stream } from 'effect'

import { AcpFailed } from '../errors'
import type { AcpAnswer } from './acp'
import type { Decide, Send } from './acp-session'

let values: Record<string, unknown> = {}
let windows = [1]
const boxes: { answer: (response: number) => void; message: string }[] = []

mock.module('../keys/private-store', () => ({
  createPrivateStore: ({
    defaults,
  }: {
    defaults: Record<string, unknown>
  }) => ({
    get: (key: string) => (key in values ? values[key] : defaults[key]),
    set: (key: string, value: unknown) => {
      values = { ...values, [key]: value }
    },
  }),
}))
mock.module('electron', () => ({
  app: { focus: () => null, getPath: () => os.tmpdir() },
  BrowserWindow: {
    fromWebContents: () => null,
    getAllWindows: () =>
      windows.map(() => ({
        show: () => null,
        webContents: { send: () => null },
      })),
    getFocusedWindow: () => null,
  },
  dialog: {
    showMessageBox: (
      _parent: unknown,
      { message, signal }: { message: string; signal: AbortSignal }
    ) => {
      const { promise, resolve } = Promise.withResolvers<{ response: number }>()
      const answer = (response: number) => resolve({ response })
      signal.addEventListener('abort', () => answer(0))
      boxes.push({ answer, message })
      return promise
    },
  },
}))

const { Acp } = await import('./acp')
const { AgentHost } = await import('./agent-host')

const toolCall = { title: 'run rm -rf build', toolCallId: 'call-1' }
let reply: (
  send: Send,
  decide: Decide
) => Effect.Effect<AcpAnswer, AcpFailed> = () =>
  Effect.succeed({ kind: 'answered', report: {} })
let cancelled: string[] = []

// WARN(cast): The host calls only `remote` and `cancel` of ACP.
const acp = Layer.succeed(Acp, {
  cancel: (chatId: string) =>
    Effect.sync(() => {
      cancelled.push(chatId)
    }),
  remote: (_prompt: unknown, send: Send, decide: Decide) => reply(send, decide),
} as unknown as typeof Acp.Service)

const runtime = ManagedRuntime.make(AgentHost.layer.pipe(Layer.provide(acp)))
const host = await runtime.runPromise(AgentHost)

const prompt = {
  agentId: 'claude',
  chatId: '0190a1b2-0000-7000-8000-0000000000a1',
  fresh: false,
  history: null,
  text: 'Drop the build folder',
}

const run = () =>
  runtime.runPromise(
    host.run(prompt, 'Chrome on a MacBook').pipe(Stream.runCollect)
  )

const askOnce = (send: Send, decide: Decide) =>
  Effect.gen(function* ask() {
    send({ id: 'ask-1', kind: 'permission', toolCall } as AcpEvent)
    const approved = yield* decide(toolCall, new AbortController().signal)
    return {
      kind: 'failed' as const,
      message: approved ? 'allowed' : 'declined',
    }
  })

const answerOf = (items: readonly RemoteAgentItem[]) =>
  items.flatMap((item) => (item.kind === 'answer' ? [item.answer] : []))

beforeEach(() => {
  values = {}
  windows = [1]
  boxes.length = 0
  cancelled = []
})

test('an ask from another device is decided only by a box in main', async () => {
  reply = askOnce
  const turn = run()
  while (boxes.length === 0) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for main to ask
    await Bun.sleep(5)
  }
  expect(boxes[0]?.message).toBe('Allow Your agent to run rm -rf build?')
  boxes[0]?.answer(1)
  const items = await turn
  expect(items[0]).toMatchObject({
    event: { kind: 'permission' },
    kind: 'event',
  })
  expect(answerOf(items)).toEqual([{ kind: 'failed', message: 'allowed' }])
})

test('with no window to ask in, an ask from another device is declined', async () => {
  windows = []
  reply = askOnce
  expect(answerOf(await run())).toEqual([
    { kind: 'failed', message: 'declined' },
  ])
  expect(boxes).toHaveLength(0)
})

test('a failure reaches the other device in Tamery’s words, never the agent’s stderr', async () => {
  reply = () =>
    Effect.fail(
      new AcpFailed({
        message: 'Claude did not start: ANTHROPIC_API_KEY=sk-ant-secret',
      })
    )
  const [answer] = answerOf(await run())
  expect(answer).toMatchObject({ kind: 'failed' })
  expect(JSON.stringify(answer)).not.toContain('sk-ant')
})

test('turned off, it lists no agents, refuses a turn and stops the ones running', async () => {
  reply = () => Effect.never
  const running = runtime.runPromiseExit(
    host.run(prompt, 'Chrome').pipe(Stream.runCollect)
  )
  await Bun.sleep(10)
  await runtime.runPromise(host.setHosting(false))

  expect(Exit.isSuccess(await running)).toBe(true)
  expect(cancelled).toEqual([prompt.chatId])
  expect(await runtime.runPromise(host.list)).toBeNull()
  expect(
    await runtime.runPromise(
      Effect.flip(host.run(prompt, 'Chrome').pipe(Stream.runCollect))
    )
  ).toMatchObject({
    _tag: 'AgentsOff',
  })
})
