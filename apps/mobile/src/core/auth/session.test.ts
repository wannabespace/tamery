import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect, Layer } from 'effect'

const kv = new Map<string, string>()
mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, value: string) => kv.set(key, value),
  },
}))

const wiped = { count: 0 }
mock.module('../storage/wipe', () => ({
  wipeLocalData: Effect.sync(() => {
    wiped.count += 1
  }),
}))

const user = { email: 'a@b.c', id: 'u1', name: 'A' }

const { DeviceEncryption } = await import('../storage/device-encryption')
const { KeychainLocked } = await import('../storage/errors')
const { Keychain } = await import('../storage/keychain')
const { sessionUser } = await import('../storage/preferences')
const { restoreSession } = await import('./restore-session')
const { sessionStore } = await import('./session')
const { fetchSessionUser } = await import('./session-api')
const { bearerToken } = await import('./token')

const stubFetch = (response: () => Response | Promise<Response>) => {
  globalThis.fetch = mock(() =>
    Promise.resolve(response())
  ) as unknown as typeof fetch
}

const keychainWith = (token: string | null | 'locked') =>
  Layer.succeed(Keychain, {
    get: () =>
      token === 'locked'
        ? Effect.fail(new KeychainLocked())
        : Effect.succeed(token),
    remove: () => Effect.void,
    set: () => Effect.void,
  })

const restore = (token: string | null | 'locked') =>
  Effect.runPromise(
    restoreSession.pipe(
      Effect.provide(keychainWith(token)),
      Effect.provide(Layer.succeed(DeviceEncryption, {} as never))
    )
  )

beforeEach(() => {
  wiped.count = 0
  bearerToken.set(null)
  sessionUser.set(null)
  sessionStore.set({ status: 'loading' })
})

test('fetchSessionUser reads the user from a bearer get-session', async () => {
  stubFetch(() => Response.json({ session: {}, user }))
  expect(await Effect.runPromise(fetchSessionUser('t'))).toEqual(user)
  const [url, init] = (globalThis.fetch as unknown as ReturnType<typeof mock>)
    .mock.calls[0] as [string, RequestInit]
  expect(url.endsWith('/auth/get-session')).toBe(true)
  expect(init.credentials).toBe('omit')
  expect(init.headers).toEqual({ authorization: 'Bearer t' })
})

test('fetchSessionUser maps 401 and an empty session to null', async () => {
  stubFetch(() => new Response(null, { status: 401 }))
  expect(await Effect.runPromise(fetchSessionUser('t'))).toBeNull()
  stubFetch(() => Response.json(null))
  expect(await Effect.runPromise(fetchSessionUser('t'))).toBeNull()
})

test('fetchSessionUser fails on a server error instead of signing out', async () => {
  stubFetch(() => new Response(null, { status: 500 }))
  const exit = await Effect.runPromiseExit(fetchSessionUser('t'))
  expect(exit._tag).toBe('Failure')
})

test('no token wipes local data and lands signed out', async () => {
  await restore(null)
  expect(wiped.count).toBe(1)
  expect(sessionStore.get()).toEqual({ notice: null, status: 'signedOut' })
})

test('a valid token signs in and caches the user', async () => {
  stubFetch(() => Response.json({ session: {}, user }))
  await restore('t')
  expect(bearerToken.get()).toBe('t')
  expect(sessionUser.get()).toEqual(user)
  expect(sessionStore.get()).toEqual({ status: 'signedIn', user })
})

test('an offline start keeps the cached user signed in', async () => {
  sessionUser.set(user)
  stubFetch(() => Promise.reject(new Error('offline')))
  await restore('t')
  expect(sessionStore.get()).toEqual({ status: 'signedIn', user })
})

test('an offline start without a cached user fails instead of signing out', async () => {
  stubFetch(() => Promise.reject(new Error('offline')))
  await restore('t')
  expect(sessionStore.get().status).toBe('failed')
})

test('a rejected token expires the session', async () => {
  sessionUser.set(user)
  stubFetch(() => new Response(null, { status: 401 }))
  await restore('t')
  expect(sessionStore.get().status).toBe('expired')
})

test('a locked keychain fails the session without wiping anything', async () => {
  await restore('locked')
  expect(sessionStore.get().status).toBe('failed')
  expect(wiped.count).toBe(0)
})
