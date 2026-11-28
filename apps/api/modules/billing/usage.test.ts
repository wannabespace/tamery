import { beforeEach, expect, mock, test } from 'bun:test'
import { setTimeout as nextTick } from 'node:timers/promises'

import { FREE_WEEKLY_LIMITS } from '@tamery/shared/usage'
import { Context, Effect } from 'effect'

import { Redis } from '~/lib/redis-service'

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
const run = Effect.runPromiseWith(Context.make(Redis, redis as never))

let aiBudgetLeft = true
mock.module('./ai-key', () => ({
  payForAi: () => Effect.succeed(aiBudgetLeft ? {} : null),
}))

let slotFree = true
mock.module('./credits', () => ({
  credits: {
    inPaidSlot: (_userId: string, call: Effect.Effect<unknown>) =>
      slotFree ? call : Effect.fail(new Error('busy')),
  },
}))

const { usage } = await import('./usage')

const context = {
  permissions: { check: () => false },
  user: { id: 'user-1' },
} as unknown as Parameters<typeof usage.get>[0]
const feature = 'filters'
const max = FREE_WEEKLY_LIMITS[feature]
const used = async () => {
  const quota = await run(usage.get(context, feature))
  return quota?.used
}

const fillTo = (count: number) =>
  Promise.all(
    Array.from({ length: count }, () => run(usage.record(context, feature)))
  )

beforeEach(() => {
  counters.clear()
  aiBudgetLeft = true
})

test('parallel calls at the limit run only the one unit left', async () => {
  await fillTo(max - 1)
  const answer = mock(async () => {
    await nextTick()
    return 'done'
  })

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
        Promise.reject(new Error('provider failed'))
      )
    )
  ).rejects.toThrow('provider failed')
  await run(
    usage.metered(context, feature, (skipCount) => {
      skipCount()
      return Promise.resolve([])
    })
  )
  expect(await used()).toBe(max - 1)

  await run(usage.metered(context, feature, () => Promise.resolve('done')))
  expect(await used()).toBe(max)
})

test('an unlimited call is held to the AI budget, never the weekly count', async () => {
  const unlimited = {
    ...context,
    permissions: { check: () => true },
  } as unknown as typeof context
  const answer = mock(() => Promise.resolve('done'))

  expect(await run(usage.metered(unlimited, feature, answer))).toBe('done')
  aiBudgetLeft = false
  await expect(
    run(usage.metered(unlimited, feature, answer))
  ).rejects.toMatchObject({ code: 'AI_BUDGET_SPENT' })
  expect(answer).toHaveBeenCalledTimes(1)
  aiBudgetLeft = true
  slotFree = false
  await expect(run(usage.metered(unlimited, feature, answer))).rejects.toThrow(
    'busy'
  )
  expect(answer).toHaveBeenCalledTimes(1)
  slotFree = true
  expect(counters.size).toBe(0)
})
