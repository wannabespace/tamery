import { expect, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime } from 'effect'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'

import { registerHandlers } from './register-handlers'

const handlers = new Map<string, Parameters<IpcMain['handle']>[1]>()

const appUrl = 'app://tamery'

registerHandlers(
  {
    ipcMain: {
      handle: (channel, handler) => {
        handlers.set(channel, handler)
      },
    },
    isAppUrl: (url) => url === appUrl,
    runtime: ManagedRuntime.make(Layer.empty),
  },
  'test',
  {
    defect: Effect.die(new Error('broken')),
    effect: Effect.succeed('found'),
    failure: Effect.fail({ message: 'locked' }),
    method: (arg: string) => Effect.succeed(`unlocked ${arg}`),
    promise: (arg: string) => Promise.resolve(`read ${arg}`),
  }
)

const invoke = (channel: string, arg?: unknown, url = appUrl) =>
  Promise.try(() =>
    handlers.get(channel)?.({ senderFrame: { url } } as IpcMainInvokeEvent, arg)
  )

test('an Effect value runs on the runtime', async () => {
  expect(await invoke('test.effect')).toBe('found')
})

test('a method returning an Effect runs with its argument', async () => {
  expect(await invoke('test.method', 'db')).toBe('unlocked db')
})

test('a method returning a promise passes its result through', async () => {
  expect(await invoke('test.promise', 'db')).toBe('read db')
})

test('a typed failure reaches the renderer as an Error with its message', async () => {
  const error = await invoke('test.failure').catch((error_: unknown) => error_)
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toBe('locked')
})

test('a defect reaches the renderer as an Error with its message', async () => {
  const error = await invoke('test.defect').catch((error_: unknown) => error_)
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toBe('broken')
})

test('a call from outside the app is refused', async () => {
  await expect(
    invoke('test.effect', undefined, 'https://example.com')
  ).rejects.toThrow('Refused test.effect from outside the app')
})
