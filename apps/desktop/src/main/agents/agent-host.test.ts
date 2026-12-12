import { beforeEach, expect, mock, test } from 'bun:test'
import os from 'node:os'

import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import type { RemoteAgentItem } from '@tamery/shared/ai/remote-agent'
import {
  Effect,
  Exit,
  Fiber,
  Layer,
  Logger,
  ManagedRuntime,
  Stream,
} from 'effect'
import { TestClock } from 'effect/testing'

import { AcpFailed } from '../errors'
import type { AcpAnswer } from './acp'
import type { Decide, Send } from './acp-session'

let values: Record<string, unknown> = {}
let windows = [1]
const boxes: {
  answer: (response: number) => void
  detail: string
  message: string
}[] = []
const sent: { channel: string; payload: unknown }[] = []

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
        webContents: {
          send: (channel: string, payload: unknown) =>
            sent.push({ channel, payload }),
        },
      })),
    getFocusedWindow: () => null,
  },
  dialog: {
    showMessageBox: (
      _parent: unknown,
      {
        detail,
        message,
        signal,
      }: { detail: string; message: string; signal?: AbortSignal }
    ) => {
      const { promise, resolve } = Promise.withResolvers<{ response: number }>()
      const answer = (response: number) => resolve({ response })
      signal?.addEventListener('abort', () => answer(0))
      boxes.push({ answer, detail, message })
      return promise
    },
  },
}))

const { Acp } = await import('./acp')
const { AgentHost } = await import('./agent-host')

const toolCall = {
  kind: 'execute' as const,
  locations: [{ path: '/work/build' }],
  rawInput: { command: 'rm -rf build' },
  title: 'run a command',
  toolCallId: 'call-1',
}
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

const askOnce = (send: Send, decide: Decide, asked = toolCall) =>
  Effect.gen(function* ask() {
    send({ id: 'ask-1', kind: 'permission', toolCall: asked } as AcpEvent)
    const approved = yield* decide(asked, new AbortController().signal)
    return {
      kind: 'failed' as const,
      message: approved ? 'allowed' : 'declined',
    }
  })

const answerOf = (items: readonly RemoteAgentItem[]) =>
  items.flatMap((item) => (item.kind === 'answer' ? [item.answer] : []))

const nextBox = async (count = 1) => {
  while (boxes.length < count) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for main to ask
    await Bun.sleep(5)
  }
  return boxes[count - 1]
}

beforeEach(() => {
  values = {}
  windows = [1]
  boxes.length = 0
  sent.length = 0
  cancelled = []
})

test('an ask from another device is decided only by a box in main, showing what it runs', async () => {
  reply = askOnce
  const turn = run()
  const box = await nextBox()
  expect(box?.message).toBe('Allow Your agent to run a command?')
  expect(box?.detail).toContain('/work/build')
  expect(box?.detail).toContain('"command": "rm -rf build"')
  expect(box?.detail).toContain('Chrome on a MacBook')
  box?.answer(1)
  const items = await turn
  expect(sent).toContainEqual({
    channel: 'agentHost.decided',
    payload: { approved: true, kind: 'execute' },
  })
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

test('an ask too long to show whole is declined without a box', async () => {
  reply = (send, decide) =>
    askOnce(send, decide, {
      ...toolCall,
      rawInput: { command: `echo ${'x'.repeat(5000)}` },
    })
  expect(answerOf(await run())).toEqual([
    { kind: 'failed', message: 'declined' },
  ])
  expect(boxes).toHaveLength(0)
})

const SECRET = ['sk', 'ant', 'api03', 'Zr8hQ2vX5nT1mK9pL4wB7cY0dF3gH6jA'].join(
  '-'
)

test('a failure reaches the other device in Tamery’s words, and the log never gets the agent’s secret', async () => {
  reply = () =>
    Effect.fail(
      new AcpFailed({
        message: `Claude did not start: ANTHROPIC_API_KEY=${SECRET}`,
      })
    )
  const logged: unknown[] = []
  const items = await runtime.runPromise(
    host
      .run(prompt, 'Chrome')
      .pipe(
        Stream.runCollect,
        Effect.provide(
          Logger.layer([Logger.make(({ message }) => logged.push(message))])
        )
      )
  )
  const [answer] = answerOf(items)
  expect(answer).toMatchObject({ kind: 'failed' })
  expect(JSON.stringify(answer)).not.toContain('sk-ant')
  expect(JSON.stringify(logged)).toContain('A turn from another device failed')
  expect(JSON.stringify(logged)).not.toContain(SECRET)
})

test('a failure in the agent’s own words is cut to what the other device takes', async () => {
  reply = () =>
    Effect.succeed({ kind: 'failed', message: 'Codex: '.repeat(500) })
  const [answer] = answerOf(await run())
  expect(answer?.kind === 'failed' && answer.message.length).toBe(1000)
})

test('stopping a turn closes the box it is asking in', async () => {
  reply = askOnce
  const turn = run()
  await nextBox()
  await runtime.runPromise(host.setHosting(false))
  await turn
  expect(sent).not.toContainEqual(
    expect.objectContaining({ channel: 'agentHost.decided' })
  )
  expect(cancelled).toEqual([prompt.chatId])
})

test('past three turns at once, another device is told to wait', async () => {
  reply = () => Effect.never
  const running = [1, 2, 3].map(() =>
    runtime.runFork(host.run(prompt, 'Chrome').pipe(Stream.runCollect))
  )
  await Bun.sleep(10)
  const [answer] = answerOf(await run())
  expect(answer).toMatchObject({ kind: 'failed' })
  expect(answer?.kind === 'failed' && answer.message).toContain(
    'already answering 3 chats'
  )
  await Promise.all(
    running.map((fiber) => runtime.runPromise(Fiber.interrupt(fiber)))
  )
})

test('a turn that goes quiet for 10 minutes is stopped on this computer', async () => {
  reply = () => Effect.never
  const items = await runtime.runPromise(
    Effect.gen(function* quiet() {
      const turn = yield* host
        .run(prompt, 'Chrome')
        .pipe(Stream.runCollect, Effect.forkChild)
      yield* Effect.promise(() => Bun.sleep(10))
      yield* TestClock.adjust('10 minutes')
      return yield* Fiber.join(turn)
    }).pipe(Effect.provide(TestClock.layer()))
  )
  expect(answerOf(items)).toEqual([
    {
      kind: 'failed',
      message:
        'Your agent sent nothing for 10 minutes, so the computer running it stopped it.',
    },
  ])
  expect(cancelled).toEqual([prompt.chatId])
})

test('turned off from a window, it is turned back on only from a box in main', async () => {
  await runtime.runPromise(host.setHosting(false))
  const declining = runtime.runPromise(host.setHosting(true))
  const first = await nextBox()
  first?.answer(0)
  const declined = await declining
  expect(declined.hosting).toBe(false)
  const allowing = runtime.runPromise(host.setHosting(true))
  const second = await nextBox(2)
  second?.answer(1)
  const allowed = await allowing
  expect(allowed.hosting).toBe(true)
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
