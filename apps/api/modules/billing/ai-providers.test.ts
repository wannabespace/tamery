import { beforeEach, expect, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime, Option } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db } = await import('@tamery/db')
const { AiFeature } = await import('@tamery/ai/usage')
const { users } = await import('@tamery/db/schema')
const { AiProviders } = await import('./ai-providers')
const { AiUsage } = await import('./ai-usage')
const { Credits } = await import('./credits')
const { PaidCallsBusy } = await import('@tamery/shared/errors/billing')
const { MAX_AI_PROVIDERS } = await import('@tamery/shared/ai/provider')
const { Db } = await import('~/platform/db')
let creditsOn = true
let slotFree = true
const aiProviders = await ManagedRuntime.make(
  AiProviders.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(Credits, {
          canUseAi: () => Effect.sync(() => creditsOn),
          inPaidSlot: <A, E, R>(
            _userId: string,
            call: Effect.Effect<A, E, R>
          ) => (slotFree ? call : Effect.fail(new PaidCallsBusy())),
        } as never),
        Layer.succeed(AiUsage, { telemetry: () => ({}) } as never)
      )
    )
  )
).runPromise(AiProviders)
const run = Effect.runPromise

let userId = ''

beforeEach(async () => {
  creditsOn = true
  slotFree = true
  await db.execute('TRUNCATE users CASCADE')
  userId = SecureRandom.uuidV7Unsafe()
  const email = `${userId}@tamery.test`
  await db
    .insert(users)
    .values({ email, id: userId, name: email, normalizedEmail: email })
})

const add = (kind: 'claude' | 'openai') =>
  run(
    aiProviders.add(userId, {
      agentId: null,
      baseUrl: null,
      family: null,
      key: `${kind}-key`,
      kind,
      model: null,
      name: null,
    })
  )

const scope = { feature: AiFeature.ChatTitle, userId: 'user' }

const addAgent = (agentId = 'claude') =>
  run(
    aiProviders.add(userId, {
      agentId,
      baseUrl: null,
      family: 'Claude',
      key: null,
      kind: 'agent',
      model: null,
      name: 'Claude Code',
    })
  )

const ids = async () => {
  const rows = await run(aiProviders.list(userId))
  return rows.map(({ id }) => id)
}

const payerFor = async (pinnedId?: string) =>
  run(
    aiProviders.payFor(
      {
        aiProviders: await run(aiProviders.enabled(userId)),
        subscription: null as never,
        user: { id: userId },
      },
      pinnedId
    )
  )

const payer = async () => {
  const payFor = await payerFor()
  if (!payFor) {
    throw new Error('no payer')
  }
  return payFor
}

const ask = async () => {
  const { answer } = await payer()
  return run(
    answer(scope, (provider) =>
      provider.kind === 'openai' ? null : Effect.succeed(provider.kind)
    ).pipe(Effect.map(Option.getOrNull))
  )
}

const kinds = async () => {
  const rows = await run(aiProviders.list(userId))
  return rows.map(({ kind }) => kind)
}

test('a new provider goes just above Tamery credits', async () => {
  expect(await kinds()).toEqual(['tamery'])

  await add('openai')
  await add('claude')

  expect(await kinds()).toEqual(['openai', 'claude', 'tamery'])
})

test('a new provider stays above credits the user moved up', async () => {
  await add('openai')
  const rows = await run(aiProviders.list(userId))
  await run(aiProviders.reorder(userId, rows.map(({ id }) => id).toReversed()))

  await add('claude')

  expect(await kinds()).toEqual(['claude', 'tamery', 'openai'])
})

test('a reorder of a stale list changes nothing, and an agent can move below another provider', async () => {
  await add('openai')
  await addAgent()
  const before = await ids()

  expect(await run(aiProviders.reorder(userId, before.slice(1)))).toBe(false)
  expect(await kinds()).toEqual(['agent', 'openai', 'tamery'])
  expect(await run(aiProviders.reorder(userId, before.toReversed()))).toBe(true)
  expect(await kinds()).toEqual(['tamery', 'openai', 'agent'])
})

test('Tamery credits are stored on the first read, last and on, and move like any row', async () => {
  const [tamery] = await ids()
  await add('openai')

  expect(tamery).toMatch(/^[\da-f]{8}-[\da-f]{4}-7/u)
  expect(await ids()).toEqual([expect.any(String), tamery])
  const listed = await ids()
  expect(await run(aiProviders.reorder(userId, listed.toReversed()))).toBe(true)
  expect(await kinds()).toEqual(['tamery', 'openai'])
})

test('a full list refuses another key but still replaces a stored agent', async () => {
  await add('openai')
  await Promise.all(
    Array.from({ length: MAX_AI_PROVIDERS - 2 }, (_, index) =>
      addAgent(`agent-${index}`)
    )
  )

  expect(await add('openai')).toBe(false)
  expect(await addAgent('agent-0')).toBe(true)
  expect(await ids()).toHaveLength(MAX_AI_PROVIDERS)
})

test('a provider holds several keys, each with its own name', async () => {
  await add('openai')
  await add('openai')
  const [first] = await run(aiProviders.list(userId))
  await run(aiProviders.update(userId, first?.id ?? '', { name: 'Work' }))

  const providers = await run(aiProviders.list(userId))

  expect(providers.map(({ kind, name }) => [kind, name])).toEqual([
    ['openai', 'Work'],
    ['openai', null],
    ['tamery', null],
  ])
})

test('every feature tries the providers in the user order, skipping agents and moving on after a failure', async () => {
  await addAgent()
  await add('openai')
  await add('claude')
  const tried: string[] = []
  const { providers, answer } = await payer()

  const result = await run(
    answer(scope, (provider) =>
      Effect.suspend(() => {
        tried.push(provider.kind)
        return provider.kind === 'openai'
          ? Effect.fail('limited')
          : Effect.succeed(provider.kind)
      })
    )
  )

  expect(providers.map(({ kind }) => kind)).toEqual([
    'openai',
    'claude',
    'tamery',
  ])
  expect(tried).toEqual(['openai', 'claude'])
  expect(result).toEqual(Option.some('claude'))
})

test('Tamery credits answer only in a free paid slot, after keys that cannot do the feature', async () => {
  await add('openai')

  expect(await ask()).toBe('tamery')
  slotFree = false
  await expect(ask()).rejects.toBeInstanceOf(PaidCallsBusy)
})

test('credits that cannot pay leave Tamery out of every payer', async () => {
  await add('openai')
  creditsOn = false

  const { providers } = await payer()

  expect(providers.map(({ kind }) => kind)).toEqual(['openai'])
})

test('a chat pinned to one provider pays with it alone, and with nobody when it cannot pay or is gone', async () => {
  await add('openai')
  await add('claude')
  const [openai, , tamery] = await ids()

  const pinned = await payerFor(openai)
  creditsOn = false

  expect(pinned?.providers.map(({ kind }) => kind)).toEqual(['openai'])
  expect(await payerFor(tamery)).toBeNull()
  expect(await payerFor(SecureRandom.uuidV7Unsafe())).toBeNull()
})
