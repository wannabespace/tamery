import { beforeEach, expect, mock, test } from 'bun:test'

import { MACHINE_PROTOCOL, machineKey } from '@tamery/shared/machine'
import type { Duration } from 'effect'
import { Effect, Exit, Fiber, Layer, RcMap, Redacted, Stream } from 'effect'
import { TestClock } from 'effect/testing'

const kv = new Map<string, string>()
mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, value: string) => kv.set(key, value),
  },
}))

const wiped = { count: 0, fails: false }
mock.module('../storage/wipe', () => ({
  wipeLocalData: Effect.suspend(() => {
    wiped.count += 1
    return wiped.fails
      ? Effect.fail(
          new LocalDataNotErased({
            cause: Redacted.make(null),
            message: 'Not erased',
          })
        )
      : Effect.void
  }),
}))

const cleaned = { count: 0 }
mock.module('../collections', () => ({
  cleanCollections: () => {
    cleaned.count += 1
  },
  getCollections: () => ({}),
  resetCollections: () => null,
}))
mock.module('../runtime', () => ({ runtime: {} }))
mock.module('react-native', () => ({ Alert: { alert: () => null } }))

const user = { email: 'a@b.c', id: 'u1', name: 'A' }

const { Engine } = await import('../engine/engine')
const engineErrors = await import('../engine/errors')
const { diagnoseFailure } = await import('../engine/diagnose')
mock.module('../engine', () => ({ ...engineErrors, diagnoseFailure, Engine }))

const { DeviceEncryption } = await import('../storage/device-encryption')
const { keychainFailed, LocalDataNotErased } = await import('../storage/errors')
const { Keychain } = await import('../storage/keychain')
const { sessionUser } = await import('../storage/preferences')
const { restoreSession } = await import('./restore-session')
const { sessionStore } = await import('./session')
const { fetchSessionUser } = await import('./session-api')
const { signIn } = await import('./sign-in')
const { SignInBrowser } = await import('./sign-in-browser')
const { signOut } = await import('./sign-out')
const { ApiClient } = await import('../api/api')
const { MachineClients } = await import('../machine/client')
type MachineClient = import('../machine/client').MachineClient
const { bearerToken } = await import('./token')
const { machinePairings } = await import('../machine/pairings')
const { runsOnSynced } = await import('../storage/preferences')

const stubFetch = (response: () => Response | Promise<Response>) => {
  globalThis.fetch = mock(() =>
    Promise.resolve(response())
  ) as unknown as typeof fetch
}

const keychainWith = (token: string | null | 'locked') =>
  Layer.succeed(Keychain, {
    get: () =>
      token === 'locked'
        ? Effect.fail(
            keychainFailed(new Error('User interaction is not allowed.'))
          )
        : Effect.succeed(token),
    remove: () =>
      token === 'locked'
        ? Effect.fail(
            keychainFailed(new Error('User interaction is not allowed.'))
          )
        : Effect.void,
    set: () => Effect.void,
  })

const restore = (token: string | null | 'locked') =>
  Effect.runPromise(
    restoreSession.pipe(
      Effect.provide(keychainWith(token)),
      Effect.provide(Layer.succeed(DeviceEncryption, {} as never))
    )
  )

const signingOut = (
  token: string | null | 'locked',
  machines = Layer.succeed(MachineClients, {} as never)
) =>
  signOut('Signed out elsewhere').pipe(
    Effect.provide(keychainWith(token)),
    Effect.provide(Layer.succeed(DeviceEncryption, {} as never)),
    Effect.provide(Layer.succeed(Engine, { reset: Effect.void } as never)),
    Effect.provide(machines)
  )

beforeEach(() => {
  cleaned.count = 0
  wiped.count = 0
  wiped.fails = false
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

test('sign-out stops sync, wipes local data and lands signed out with its notice', async () => {
  bearerToken.set('t')
  sessionUser.set(user)
  stubFetch(() => Response.json({}))
  await Effect.runPromise(signingOut('t'))
  expect(cleaned.count).toBe(1)
  expect(wiped.count).toBe(1)
  expect(bearerToken.get()).toBeNull()
  expect(sessionUser.get()).toBeNull()
  expect(sessionStore.get()).toEqual({
    notice: 'Signed out elsewhere',
    status: 'signedOut',
  })
})

test('sign-out revokes each pairing on its machine, then forgets it and what Runs on was', async () => {
  const unpaired: (string | null)[] = []
  machinePairings.set({
    m1: {
      browserId: 'b1',
      key: 'k',
      machineId: 'm1',
      name: 'Laptop',
      secret: 's',
    },
  })
  runsOnSynced.set(true)
  bearerToken.set('t')
  stubFetch(() => Response.json({}))
  const machines = Layer.effect(
    MachineClients,
    RcMap.make({
      lookup: ({ secret }) =>
        Effect.succeed({
          GreetMachine: ({ nonce }: { nonce: string }) =>
            Effect.succeed({
              proof: machineKey.proof(machineKey.hash('s'), nonce),
              protocol: MACHINE_PROTOCOL,
            }),
          UnpairBrowser: () =>
            Effect.sync(() => {
              unpaired.push(secret)
            }),
          // WARN(cast): A fake answers only the calls revoking makes.
        } as unknown as MachineClient),
    })
  )
  await Effect.runPromise(signingOut('t', machines))
  expect(unpaired).toEqual(['s'])
  expect(machinePairings.get()).toEqual({})
  expect(runsOnSynced.get()).toBe(false)
})

test('a locked keychain still ends signed out instead of leaving a blank app', async () => {
  bearerToken.set('t')
  sessionStore.set({ reason: null, status: 'expired' })
  stubFetch(() => Response.json({}))
  const exit = await Effect.runPromiseExit(signingOut('locked'))
  expect(Exit.isFailure(exit)).toBe(true)
  expect(bearerToken.get()).toBeNull()
  expect(sessionStore.get().status).toBe('signedOut')
})

test('a sign-out request that never answers gives up after 5 seconds', async () => {
  bearerToken.set('t')
  stubFetch(() => Effect.runPromise(Effect.never))
  await Effect.runPromise(
    Effect.gen(function* run() {
      const fiber = yield* Effect.forkChild(signingOut('t'))
      yield* TestClock.adjust('5 seconds')
      yield* Fiber.join(fiber)
    }).pipe(Effect.provide(TestClock.layer()))
  )
  expect(sessionStore.get().status).toBe('signedOut')
})

test('a wipe that fails on launch still lands signed out and says so', async () => {
  wiped.fails = true
  await restore(null)
  expect(sessionStore.get()).toEqual({
    notice: 'Not erased',
    status: 'signedOut',
  })
})

test('a wipe that fails on sign-out ends signed out and reports it', async () => {
  wiped.fails = true
  bearerToken.set('t')
  stubFetch(() => Response.json({}))
  const exit = await Effect.runPromiseExit(signingOut('t'))
  expect(String(Exit.isFailure(exit) && exit.cause)).toContain(
    'LocalDataNotErased'
  )
  expect(sessionStore.get().status).toBe('signedOut')
})

const signingIn = (readyAfter: Duration.Input) => {
  const exchanged = { count: 0 }
  const ready = Stream.fromEffect(
    Effect.sleep(readyAfter).pipe(Effect.as({ ready: true }))
  )
  const run = signIn().pipe(
    Effect.provide(keychainWith(null)),
    Effect.provide(
      Layer.succeed(SignInBrowser, {
        dismiss: Effect.void,
        open: () => Effect.void,
      })
    ),
    Effect.provide(
      Layer.succeed(ApiClient, {
        ExchangeSignInChallenge: () =>
          Effect.sync(() => {
            exchanged.count += 1
            return { token: 't' }
          }),
        ListenSignInChallenge: () =>
          Stream.concat(Stream.make({ ready: false }), ready),
      } as never)
    )
  )
  return Effect.gen(function* signingInWithClock() {
    const fiber = yield* Effect.forkChild(Effect.exit(run))
    yield* TestClock.adjust('3 seconds')
    return { exchanged, exit: yield* Fiber.join(fiber) }
  }).pipe(Effect.provide(TestClock.layer()), Effect.runPromise)
}

test('Done before the ready event of a confirmed sign-in still signs in', async () => {
  stubFetch(() => new Response(null, { status: 401 }))
  const { exchanged, exit } = await signingIn('2 seconds')
  expect(exchanged.count).toBe(1)
  expect(String(Exit.isFailure(exit) && exit.cause)).toContain(
    'SessionCheckFailed'
  )
})

test('Done without a confirmation cancels the sign-in', async () => {
  const { exchanged, exit } = await signingIn('1 hour')
  expect(exchanged.count).toBe(0)
  expect(String(Exit.isFailure(exit) && exit.cause)).toContain(
    'SignInCancelled'
  )
})
