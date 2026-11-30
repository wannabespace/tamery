import { afterAll, beforeEach, expect, mock, test } from 'bun:test'

import { ManagedRuntime } from 'effect'

let values: Record<string, unknown> = {}
let writable = true
let shouldReEncrypt = false

mock.module('./private-store', () => ({
  createPrivateStore: () => ({
    delete: (key: string) => {
      Reflect.deleteProperty(values, key)
    },
    get: (key: string) => values[key],
    has: (key: string) => key in values,
    set: (key: string, value: unknown) => {
      if (!writable) {
        throw new Error('ENOSPC: no space left on device')
      }
      values = { ...values, [key]: value }
    },
  }),
}))
mock.module('electron', () => ({
  safeStorage: {
    decryptStringAsync: (sealed: Buffer) =>
      Promise.resolve({ result: sealed.toString(), shouldReEncrypt }),
    encryptStringAsync: (key: string) => Promise.resolve(Buffer.from(key)),
    getSelectedStorageBackend: () => 'gnome_libsecret',
    isAsyncEncryptionAvailable: () => Promise.resolve(true),
  },
}))

const { DeviceEncryption } = await import('./device-encryption')

const runtime = ManagedRuntime.make(DeviceEncryption.layer)
const deviceEncryption = await runtime.runPromise(DeviceEncryption)

beforeEach(async () => {
  await runtime.runPromise(deviceEncryption.reset)
  values = {}
  writable = true
  shouldReEncrypt = false
})

afterAll(() => runtime.dispose())

test('a key the store cannot save fails creation, and the next call creates it', async () => {
  writable = false
  await expect(runtime.runPromise(deviceEncryption.createKey)).rejects.toThrow(
    'ENOSPC'
  )
  writable = true
  expect(await runtime.runPromise(deviceEncryption.createKey)).toBe(true)
})

test('a saved key whose rewrap cannot be saved still decrypts', async () => {
  expect(await runtime.runPromise(deviceEncryption.createKey)).toBe(true)
  const encrypted = await runtime.runPromise(deviceEncryption.encrypt('secret'))
  shouldReEncrypt = true
  writable = false
  const restarted = ManagedRuntime.make(DeviceEncryption.layer)
  const reopened = await restarted.runPromise(DeviceEncryption)
  expect(await restarted.runPromise(reopened.decrypt(encrypted))).toBe('secret')
  await restarted.dispose()
})
