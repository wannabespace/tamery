import { beforeEach, expect, test } from 'bun:test'

import { Effect } from 'effect'

import { makeDeviceEncryption } from './device-key'

let values: { wrappedKey?: string } = {}
let writable = true
let shouldReEncrypt = false

const open = () =>
  Effect.runPromise(
    makeDeviceEncryption(
      {
        delete: (key) => {
          Reflect.deleteProperty(values, key)
        },
        get: (key) => values[key],
        has: (key) => key in values,
        set: (key, value) => {
          if (!writable) {
            throw new Error('ENOSPC: no space left on device')
          }
          values = { ...values, [key]: value }
        },
      },
      {
        decryptStringAsync: (sealed) =>
          Promise.resolve({ result: sealed.toString(), shouldReEncrypt }),
        encryptStringAsync: (key) => Promise.resolve(Buffer.from(key)),
        getSelectedStorageBackend: () => 'gnome_libsecret',
        isAsyncEncryptionAvailable: () => Promise.resolve(true),
      }
    )
  )

beforeEach(() => {
  values = {}
  writable = true
  shouldReEncrypt = false
})

test('a key the store cannot save fails creation, and the next call creates it', async () => {
  const deviceEncryption = await open()
  writable = false
  await expect(Effect.runPromise(deviceEncryption.createKey)).rejects.toThrow(
    'ENOSPC'
  )
  writable = true
  expect(await Effect.runPromise(deviceEncryption.createKey)).toBe(true)
})

test('a saved key whose rewrap cannot be saved still decrypts', async () => {
  const deviceEncryption = await open()
  expect(await Effect.runPromise(deviceEncryption.createKey)).toBe(true)
  const encrypted = await Effect.runPromise(deviceEncryption.encrypt('secret'))
  shouldReEncrypt = true
  writable = false
  const reopened = await open()
  expect(await Effect.runPromise(reopened.decrypt(encrypted))).toBe('secret')
})
