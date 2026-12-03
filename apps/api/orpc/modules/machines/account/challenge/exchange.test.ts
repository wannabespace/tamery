import '@orpc/effect/extensions/effect'
import '@orpc/effect/extensions/schema'
import { beforeEach, expect, mock, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import { call, os } from '@orpc/server'
import { challenge } from '@tamery/shared/challenge'
import { Layer, ManagedRuntime } from 'effect'

const store = new Map<string, string>()
const redis = {
  del: (key: string) => Promise.resolve(Number(store.delete(key))),
  getDel: (key: string) => {
    const value = store.get(key) ?? null
    store.delete(key)
    return Promise.resolve(value)
  },
  setEx: (key: string, _ttl: number, value: string) => {
    store.set(key, value)
    return Promise.resolve()
  },
}

const createSession = mock((userId: string) =>
  Promise.resolve({ ipAddress: null, token: 'token', userAgent: null, userId })
)
const sendNewSignInEmail = mock(() => Promise.resolve())
mock.module('~/lib/auth', () => ({
  auth: {
    $context: Promise.resolve({
      internalAdapter: { createSession },
      secret: 'test-secret',
    }),
  },
  sendNewSignInEmail,
}))
mock.module('~/orpc', () => ({ orpc: os }))

const { BackgroundWork } = await import('~/platform/background')
const { SignInChallenges } =
  await import('~/modules/machines/sign-in-challenge')
const { exchange } = await import('./exchange')

const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    BackgroundWork.layer,
    SignInChallenges.layer.pipe(
      Layer.provide(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never)
      )
    )
  )
)
const services = await runtime.context()
const challenges = await runtime.runPromise(SignInChallenges)

const verifier = challenge.generateVerifier()
const codeChallenge = challenge.generateCode(verifier)
const exchangeSignIn = () =>
  call(
    exchange,
    { codeChallenge, verifier },
    {
      context: {
        'effect/context': services,
        headers: new Headers(),
      } as never,
    }
  )

beforeEach(async () => {
  store.clear()
  createSession.mockClear()
  sendNewSignInEmail.mockImplementation(() => Promise.resolve())
  await runtime.runPromise(
    challenges.setSignIn(codeChallenge, { newUser: false, userId: 'user-1' })
  )
})

test('two exchanges of one sign-in create one session', async () => {
  const results = await Promise.allSettled([exchangeSignIn(), exchangeSignIn()])

  expect(results.map((result) => result.status).toSorted()).toEqual([
    'fulfilled',
    'rejected',
  ])
  expect(createSession).toHaveBeenCalledTimes(1)
})

test('the token does not wait for the new-sign-in email', async () => {
  sendNewSignInEmail.mockImplementation(
    () => Promise.withResolvers<undefined>().promise
  )

  const { token } = await exchangeSignIn()
  expect(token).toStartWith('token.')
})
