import { beforeEach, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { setTimeout as nextTick } from 'node:timers/promises'

import type { McpReply } from '@tamery/shared/ai/mcp'
import { Effect, Fiber } from 'effect'
import { TestClock } from 'effect/testing'

type FakePort = EventEmitter & { postMessage: (data: unknown) => void }

const link = (from: EventEmitter, to: EventEmitter) =>
  Object.assign(from, {
    close: () => null,
    postMessage: (data: unknown) => to.emit('message', { data }),
    start: () => null,
  })

const FakeMessageChannel = function FakeMessageChannel() {
  // oxlint-disable-next-line unicorn/prefer-event-target -- Electron's MessagePortMain is a Node EventEmitter.
  const [port1, port2] = [new EventEmitter(), new EventEmitter()]
  return { port1: link(port1, port2), port2: link(port2, port1) }
}

// oxlint-disable-next-line unicorn/prefer-event-target -- Electron's BrowserWindow is a Node EventEmitter.
class FakeWindow extends EventEmitter {
  loading = false
  reply: McpReply = { result: 'answered' }
  webContents = {
    isLoading: () => this.loading,
    postMessage: (_channel: string, _request: unknown, [port]: FakePort[]) =>
      port?.postMessage(this.reply),
  }

  close() {
    windows = windows.filter((window) => window !== this)
    this.emit('closed')
  }
}

let windows: FakeWindow[] = []
let opened = 0
const quitListeners: (() => void)[] = []

mock.module('electron', () => ({
  app: {
    once: (_event: string, listener: () => void) =>
      quitListeners.push(listener),
  },
  BrowserWindow: { getAllWindows: () => windows },
  MessageChannelMain: FakeMessageChannel,
}))

mock.module('../windows/capture', () => ({
  capture: { later: () => null, now: () => null, sendPending: () => null },
}))

const { backgroundWindow } = await import('../windows/background-window')
const { askRenderer } = await import('./mcp-renderer')

const openHidden = () => {
  opened += 1
  const window = new FakeWindow()
  window.loading = true
  windows = [...windows, window]
  return window
}

backgroundWindow.setup(openHidden as never)

const connections = () =>
  Effect.runPromise(
    askRenderer({ args: undefined, method: 'connections' }).pipe(
      Effect.match({
        onFailure: (error) => error.message,
        onSuccess: (result) => result,
      })
    )
  )

beforeEach(() => {
  for (const window of windows) {
    window.close()
  }
  opened = 0
})

test('two calls with no window open start one background window and both get answered', async () => {
  const answers = Promise.all([connections(), connections()])
  await nextTick(50)
  expect(opened).toBe(1)
  for (const window of windows) {
    window.loading = false
  }
  expect(await answers).toEqual(['answered', 'answered'])
  expect(opened).toBe(1)
})

test('a window still loading is waited for instead of answering "sign in first"', async () => {
  const window = new FakeWindow()
  window.loading = true
  windows = [window]
  const answer = connections()
  await nextTick(300)
  window.loading = false
  expect(await answer).toBe('answered')
  expect(opened).toBe(0)
})

test('the background window stops being waited for once it is shown', async () => {
  const answer = connections()
  await nextTick(50)
  const [window] = windows
  if (!window) {
    throw new Error('No background window opened')
  }
  window.reply = { idle: true }
  window.loading = false
  window.emit('show')
  expect(await answer).toBe('Open Tamery and sign in first.')
})

test('a window that never loads gives up after 30 seconds with "still starting"', async () => {
  const window = new FakeWindow()
  window.loading = true
  windows = [window]
  const exit = await Effect.runPromise(
    Effect.gen(function* waitOut() {
      const fiber = yield* askRenderer({
        args: undefined,
        method: 'connections',
      }).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust('29 seconds')
      expect(fiber.pollUnsafe()).toBeUndefined()
      yield* TestClock.adjust('2 seconds')
      return yield* Fiber.join(fiber)
    }).pipe(Effect.provide(TestClock.layer()))
  )
  expect(exit.message).toBe(
    'Tamery is still starting. Try again in a few seconds.'
  )
})

test('no background window opens while Tamery quits', async () => {
  for (const listener of quitListeners) {
    listener()
  }
  expect(await connections()).toBe('Open Tamery and sign in first.')
  expect(opened).toBe(0)
})
