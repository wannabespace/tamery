import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect } from 'effect'

let windows: { isVisible: () => boolean }[] = []
let quits = 0
let trays = 0
let trayHost = true
let busCalls = 0
const quitListeners: (() => void)[] = []

const FakeTray = function FakeTray() {
  trays += 1
  return {
    destroy: () => {
      trays -= 1
    },
    on: () => null,
    setContextMenu: () => null,
    setToolTip: () => null,
  }
}

mock.module('electron', () => ({
  app: {
    once: (_event: string, listener: () => void) =>
      quitListeners.push(listener),
    quit: () => {
      quits += 1
    },
  },
  BrowserWindow: { getAllWindows: () => windows },
  Menu: { buildFromTemplate: () => null },
  Tray: FakeTray,
}))

mock.module('node:child_process', () => ({
  execFile: (
    _file: string,
    _args: string[],
    _options: unknown,
    done: (error: Error | null, output?: { stdout: string }) => void
  ) => {
    busCalls += 1
    done(null, { stdout: `   boolean ${trayHost}` })
  },
}))

mock.module('./app-icon', () => ({ trayIcon: () => null }))
mock.module('./capture', () => ({
  capture: { later: () => null, now: () => null, sendPending: () => null },
}))
mock.module('./deep-link', () => ({ focusMainWindow: () => null }))

const { backgroundWindow } = await import('./background-window')
const { tray } = await import('./tray')

backgroundWindow.setup(() => {
  throw new Error('No background window in these tests')
})

const { platform } = process

const closeLastWindow = async (
  os: NodeJS.Platform,
  isMcpRunning: () => boolean
) => {
  Object.defineProperty(process, 'platform', { value: os })
  await Effect.runPromise(tray.keepServingOrQuit(isMcpRunning))
  Object.defineProperty(process, 'platform', { value: platform })
}

beforeEach(() => {
  tray.hide()
  windows = []
  quits = 0
  trayHost = true
  busCalls = 0
})

test('macOS keeps running in the Dock without a tray', async () => {
  await closeLastWindow('darwin', () => false)
  expect({ quits, trays }).toEqual({ quits: 0, trays: 0 })
})

test('with the MCP server off, closing the last window quits', async () => {
  await closeLastWindow('win32', () => false)
  expect({ quits, trays }).toEqual({ quits: 1, trays: 0 })
})

test('Windows keeps a running server in the tray', async () => {
  await closeLastWindow('win32', () => true)
  expect({ busCalls, quits, trays }).toEqual({
    busCalls: 0,
    quits: 0,
    trays: 1,
  })
})

test('Linux with a tray host keeps a running server in the tray', async () => {
  await closeLastWindow('linux', () => true)
  expect({ quits, trays }).toEqual({ quits: 0, trays: 1 })
})

test('Linux without a tray host quits instead of running unreachable', async () => {
  trayHost = false
  await closeLastWindow('linux', () => true)
  expect({ quits, trays }).toEqual({ quits: 1, trays: 0 })
})

test('a window still open keeps Tamery as it is', async () => {
  windows = [{ isVisible: () => true }]
  await closeLastWindow('win32', () => false)
  expect({ quits, trays }).toEqual({ quits: 0, trays: 0 })
})

test('while quitting, nothing reads the disposed runtime or shows a tray', async () => {
  for (const listener of quitListeners) {
    listener()
  }
  await closeLastWindow('win32', () => {
    throw new Error('ManagedRuntime disposed')
  })
  expect({ quits, trays }).toEqual({ quits: 0, trays: 0 })
})
