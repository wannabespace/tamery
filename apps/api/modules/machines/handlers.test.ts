import { beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import { NodeRedis } from '@effect/platform-node'
import type {
  CurrentSession as Session,
  RequestInfo as Info,
} from '@tamery/api-contract/context'
import { challenge } from '@tamery/shared/auth/challenge'
import type { MachineId } from '@tamery/shared/machine'
import { TAMERY_CLOUD } from '@tamery/shared/machine'
import { Effect, Layer, ManagedRuntime, Schema } from 'effect'
import { RateLimiter } from 'effect/persistence'

Object.assign(process.env, {
  DATABASE_URL: 'postgres://test@127.0.0.1:1/test',
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})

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
mock.module('~/auth/auth', () => ({
  auth: {
    $context: Promise.resolve({
      internalAdapter: { createSession },
      secret: 'test-secret',
    }),
  },
  sendNewSignInEmail,
}))
mock.module('~/modules/workspaces', () => ({
  EncryptionKeys: {},
  inEditableWorkspace: () => () => null,
  inMemberWorkspace: () => () => null,
  Workspaces: {},
}))

let stored: unknown[] = []
const canRunOn = mock((_userId: string, _machineId: MachineId) =>
  Promise.resolve(true)
)
const returning = (values: object) => () =>
  Effect.succeed([{ createdAt: new Date(), updatedAt: new Date(), ...values }])
const query = {
  insert: () => ({
    values: (values: { machineId: unknown }) => {
      stored.push(values.machineId)
      return {
        onConflictDoUpdate: () => ({ returning: returning(values) }),
      }
    },
  }),
  select: () => ({
    from: () => ({ where: () => Effect.succeed([{ id: 'connection' }]) }),
  }),
  update: () => ({
    set: (values: { machineId: unknown }) => {
      stored.push(values.machineId)
      return { where: () => ({ returning: returning(values) }) }
    },
  }),
}

const { Connections } = await import('~/modules/connections')
const { BackgroundWork } = await import('~/platform/background')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
const { CurrentSession, RequestInfo } =
  await import('@tamery/api-contract/context')
const { MachineAttestations } = await import('./attestation')
const { ConnectionMachines } = await import('./connection-machines')
const { MachineLinks } = await import('./link')
const { machinesHandlers } = await import('./handlers')
const { Machines } = await import('./machines')
const { MachinesRpcs } = await import('@tamery/api-contract/machines')
const { UpdateConnectionMachine } =
  await import('@tamery/api-contract/machines/update-connection-machine')
const { SignInChallenges } = await import('./sign-in-challenge')

const runtime = ManagedRuntime.make(
  Layer.merge(machinesHandlers, SignInChallenges.layer).pipe(
    Layer.provide(ConnectionMachines.layer),
    Layer.provide(
      Layer.mergeAll(
        BackgroundWork.layer,
        SignInChallenges.layer,
        Layer.succeed(MachineAttestations, {} as never),
        Layer.succeed(Connections, {} as never),
        Layer.succeed(MachineLinks, {} as never),
        Layer.succeed(RateLimiter.RateLimiter, {} as never),
        Layer.succeed(Publisher, (() => ({
          publish: () => Effect.void,
        })) as never),
        Layer.succeed(Db, {
          ...query,
          transaction: (run: () => unknown) => run(),
        } as never),
        Layer.succeed(Machines, {
          canRunOn: (userId: string, machineId: MachineId) =>
            Effect.promise(() => canRunOn(userId, machineId)),
        } as never)
      )
    ),
    Layer.provide(
      Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never)
    )
  )
)
const challenges = await runtime.runPromise(SignInChallenges)

const id = (n: number) => `0190a000-0000-7000-8000-00000000000${n}`
const [create, update, exchange] = await runtime.runPromise(
  Effect.all([
    MachinesRpcs.accessHandler('CreateConnectionMachine'),
    MachinesRpcs.accessHandler('UpdateConnectionMachine'),
    MachinesRpcs.accessHandler('ExchangeSignInChallenge'),
  ])
)
const run = <A, E>(effect: Effect.Effect<A, E, Info | Session>) =>
  runtime.runPromise(
    effect.pipe(
      Effect.provideService(CurrentSession, { user: { id: id(9) } } as never),
      Effect.provideService(RequestInfo, { headers: new Headers() } as never)
    )
  )

const verifier = challenge.generateVerifier()
const codeChallenge = challenge.generateCode(verifier)

beforeEach(async () => {
  stored = []
  canRunOn.mockClear()
  store.clear()
  createSession.mockClear()
  sendNewSignInEmail.mockImplementation(() => Promise.resolve())
  await runtime.runPromise(
    challenges.setSignIn(codeChallenge, { newUser: false, userId: 'user-1' })
  )
})

test('Tamery Cloud is stored as TAMERY_CLOUD, never checked as a machine', async () => {
  await run(
    create(
      { connectionId: id(2), id: id(1), machineId: TAMERY_CLOUD },
      {} as never
    )
  )
  await run(update({ id: id(1), machineId: TAMERY_CLOUD }, {} as never))

  expect(stored).toEqual([TAMERY_CLOUD, TAMERY_CLOUD])
  expect(canRunOn).not.toHaveBeenCalled()
})

test('no machine is refused', () => {
  expect(() =>
    Schema.decodeUnknownSync(UpdateConnectionMachine.payloadSchema)({
      id: id(1),
      machineId: null,
    })
  ).toThrow()
})

test('a machine is checked and stored as itself', async () => {
  await run(update({ id: id(1), machineId: id(3) }, {} as never))

  expect(stored).toEqual([id(3)])
  expect(canRunOn).toHaveBeenCalledWith(id(9), id(3))
})

test('two exchanges of one sign-in create one session', async () => {
  const results = await Promise.allSettled([
    run(exchange({ codeChallenge, verifier }, {} as never)),
    run(exchange({ codeChallenge, verifier }, {} as never)),
  ])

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

  expect(
    await run(exchange({ codeChallenge, verifier }, {} as never))
  ).toMatchObject({ token: expect.stringMatching(/^token\./u) })
})

test.each(['{', '{"newUser":"false","userId":"user-1"}'])(
  'a sign-in stored as %s is claimed but creates no session',
  async (value) => {
    store.set(`code-challenge:${codeChallenge}`, value)
    await expect(
      run(exchange({ codeChallenge, verifier }, {} as never))
    ).rejects.toThrow("We couldn't authenticate you")
    expect(store.size).toBe(0)
    expect(createSession).not.toHaveBeenCalled()
  }
)
