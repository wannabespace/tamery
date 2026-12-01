import { beforeEach, expect, mock, test } from 'bun:test'
import { setTimeout as nextTick } from 'node:timers/promises'

import { NodeRedis } from '@effect/platform-node'
import { FREE_WEEKLY_LIMITS } from '@tamery/shared/usage'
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

const { AiProviders } = await import('./ai-providers')
const { Credits } = await import('./credits')
const { Usage } = await import('./usage')
const { permissions: permix } = await import('~/orpc/permissions')

const usage = await ManagedRuntime.make(
  Usage.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never),
        Layer.succeed(AiProviders, {
          payFor: () => Effect.succeed(aiBudgetLeft ? {} : null),
        } as never),
        Layer.succeed(Credits, {
          inPaidSlot: (_userId: string, call: Effect.Effect<unknown>) =>
            slotFree ? call : Effect.fail(new Error('busy')),
        } as never)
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
})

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
