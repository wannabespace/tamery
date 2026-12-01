import {
  afterEach,
  beforeEach,
  expect,
  mock,
  setSystemTime,
  test,
} from 'bun:test'
import { setTimeout as nextTick } from 'node:timers/promises'

import { NodeRedis } from '@effect/platform-node'
import {
  FREE_CHAT_TURNS_PER_DAY,
  FREE_WEEKLY_LIMITS,
} from '@tamery/shared/usage'
import { Effect, Layer, ManagedRuntime } from 'effect'

import type { permissions } from '~/orpc/permissions'

const counters = new Map<string, number>()
const add = async (key: string, by: number) => {
  await nextTick()
  const value = (counters.get(key) ?? 0) + by
  counters.set(key, value)
  return value
}

const redis = {
  decr: (key: string) => add(key, -1),
  get: (key: string) => Promise.resolve(counters.get(key) ?? null),
  multi: () => {
    let incremented = ''
    const chain = {
      exec: async () => [await add(incremented, 1)],
      expireAt: () => chain,
      incr: (key: string) => {
        incremented = key
        return chain
      },
    }
    return chain
  },
}
let aiBudgetLeft = true
let slotFree = true
let freeSpentToday = 0
let tameryFree = true

const { AiProviders } = await import('./ai-providers')
const { Credits } = await import('./credits')
const { Usage } = await import('./usage')
const { permissions: permix } = await import('~/orpc/permissions')
const { ApiConfig } = await import('~/platform/config')

const usage = await ManagedRuntime.make(
  Usage.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(AiProviders, {
          payable: () => Effect.sync(() => [{ free: tameryFree }]),
          payFor: () => Effect.succeed(aiBudgetLeft ? {} : null),
        } as never),
        Layer.succeed(Credits, {
          freeChatSpent: Effect.sync(() => freeSpentToday),
          inPaidSlot: (_userId: string, call: Effect.Effect<unknown>) =>
            slotFree ? call : Effect.fail(new Error('busy')),
        } as never),
        Layer.succeed(ApiConfig, { FREE_CHAT_DAILY_BUDGET_USD: 50 } as never)
      )
    )
  )
).runPromise(Usage)

let unlimited = false
const run = <A, E>(
  effect: Effect.Effect<A, E, typeof permissions.Tag.Identifier>
) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(permix.layer({ ai: { filter: { unlimited } } } as never))
    )
  )

const context = {
  aiProviders: null,
  subscription: null,
  user: { id: 'user-1' },
}
const feature = 'filters'
const max = FREE_WEEKLY_LIMITS[feature]
const used = async () => {
  const quota = await run(usage.get(context.user.id, feature))
  return quota?.used
}

const fillTo = (count: number) =>
  Promise.all(
    Array.from({ length: count }, () =>
      run(usage.record(context.user.id, feature))
    )
  )

beforeEach(() => {
  counters.clear()
  aiBudgetLeft = true
  unlimited = false
  freeSpentToday = 0
  tameryFree = true
})

afterEach(() => {
  setSystemTime()
})

const takeFreeChat = () =>
  Effect.runPromise(usage.takeFreeChat(context.user.id))
const getFreeChat = () => Effect.runPromise(usage.freeChat(context))
const freeChatUsed = async () => {
  const freeChat = await getFreeChat()
  return freeChat?.used
}

const takeFreeChats = (count: number) =>
  Promise.all(Array.from({ length: count }, takeFreeChat))

test('parallel calls at the limit run only the one unit left', async () => {
  await fillTo(max - 1)
  const answer = mock(() =>
    Effect.promise(async () => {
      await nextTick()
      return 'done'
    })
  )

  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () =>
      run(usage.metered(context, feature, answer))
    )
  )

  expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
  expect(
    results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason.code] : []
    )
  ).toEqual(Array.from({ length: 4 }, () => 'TOO_MANY_REQUESTS'))
  expect(answer).toHaveBeenCalledTimes(1)
  expect(await used()).toBe(max)
})

test('a call that fails or skips its count gives its unit back', async () => {
  await fillTo(max - 1)

  await expect(
    run(
      usage.metered(context, feature, () =>
        Effect.promise(() => Promise.reject(new Error('provider failed')))
      )
    )
  ).rejects.toThrow('provider failed')
  await run(
    usage.metered(context, feature, (skipCount) => {
      skipCount()
      return Effect.succeed([])
    })
  )
  expect(await used()).toBe(max - 1)

  await run(usage.metered(context, feature, () => Effect.succeed('done')))
  expect(await used()).toBe(max)
})

test('a call cancelled while its unit is taken gives the unit back', async () => {
  const answer = mock(() => Effect.succeed('done'))
  const { multi } = redis
  const taking = Promise.withResolvers<boolean>()
  redis.multi = () => {
    taking.resolve(true)
    return multi()
  }
  const controller = new AbortController()
  const call = Effect.runPromise(
    usage
      .metered(context, feature, answer)
      .pipe(
        Effect.provide(permix.layer({ ai: { filter: { unlimited } } } as never))
      ),
    { signal: controller.signal }
  )
  try {
    await taking.promise
    controller.abort()
    await expect(call).rejects.toBeDefined()
  } finally {
    redis.multi = multi
  }
  await nextTick()
  expect(answer).not.toHaveBeenCalled()
  expect(await used()).toBe(0)
})

test('an unlimited call is held to the AI budget, never the weekly count', async () => {
  unlimited = true
  const answer = mock(() => Effect.succeed('done'))

  expect(await run(usage.metered(context, feature, answer))).toBe('done')
  aiBudgetLeft = false
  await expect(
    run(usage.metered(context, feature, answer))
  ).rejects.toMatchObject({ code: 'AI_BUDGET_SPENT' })
  expect(answer).toHaveBeenCalledTimes(1)
  aiBudgetLeft = true
  slotFree = false
  await expect(run(usage.metered(context, feature, answer))).rejects.toThrow(
    'busy'
  )
  expect(answer).toHaveBeenCalledTimes(1)
  slotFree = true
  expect(counters.size).toBe(0)
})

test('parallel free replies at the daily limit admit only the one left', async () => {
  await takeFreeChats(FREE_CHAT_TURNS_PER_DAY - 1)

  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () => takeFreeChat())
  )

  expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
  expect(
    results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason.code] : []
    )
  ).toEqual(Array.from({ length: 4 }, () => 'AI_BUDGET_SPENT'))
  expect(await freeChatUsed()).toBe(FREE_CHAT_TURNS_PER_DAY)
})

test('a free reply given back can be taken again', async () => {
  await takeFreeChats(FREE_CHAT_TURNS_PER_DAY - 1)
  const giveBack = await takeFreeChat()
  await expect(takeFreeChat()).rejects.toMatchObject({
    code: 'AI_BUDGET_SPENT',
  })

  await Effect.runPromise(giveBack)
  await takeFreeChat()
  expect(await freeChatUsed()).toBe(FREE_CHAT_TURNS_PER_DAY)
})

test('the free allowance comes back at UTC midnight', async () => {
  setSystemTime(new Date('2026-12-01T23:59:59Z'))
  await takeFreeChats(FREE_CHAT_TURNS_PER_DAY)
  await expect(takeFreeChat()).rejects.toMatchObject({
    code: 'AI_BUDGET_SPENT',
  })

  setSystemTime(new Date('2026-12-02T00:00:00Z'))
  expect(await freeChatUsed()).toBe(0)
  await takeFreeChat()
  const freeChat = await getFreeChat()
  expect(freeChat?.resetAt).toEqual(new Date('2026-12-03T00:00:00Z'))
})

test('a spent daily budget pauses free replies for everyone without counting', async () => {
  freeSpentToday = 50

  await expect(takeFreeChat()).rejects.toMatchObject({
    code: 'AI_BUDGET_SPENT',
    message: expect.stringContaining('paused'),
  })
  expect(await getFreeChat()).toMatchObject({
    paused: true,
    used: 0,
  })
})

test('a user whose Tamery credits pay has no free allowance to show', async () => {
  tameryFree = false

  expect(await getFreeChat()).toBeNull()
})
