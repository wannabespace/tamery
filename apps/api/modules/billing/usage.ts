import { ORPCError } from '@orpc/server'
import { aiBudgetErrors } from '@tamery/shared/credits'
import type { MeteredFeature } from '@tamery/shared/usage'
import { FREE_WEEKLY_LIMITS, usageResetsAt } from '@tamery/shared/usage'
import { Effect, Exit } from 'effect'

import { Redis } from '~/lib/redis-service'
import type { permix } from '~/orpc'

import { payForAi } from './ai-key'
import { credits } from './credits'

const unlimitedPermission = {
  complete: 'ai.query.completeUnlimited',
  filters: 'ai.filter.unlimited',
  mcp: 'mcp.unlimited',
} as const satisfies Record<MeteredFeature, typeof permix.$inferPath>

const limitReachedMessage = {
  complete:
    'Weekly AI autocomplete limit reached. Upgrade to Pro for unlimited suggestions.',
  filters:
    'You have reached the free AI usage limit. Please subscribe to a Pro plan to continue using AI features.',
} as const satisfies Partial<Record<MeteredFeature, string>>

type UsageContext = ReturnType<typeof permix.setupContext> &
  Parameters<typeof payForAi>[0]

const getKey = (userId: string, feature: MeteredFeature, resetsAt: number) =>
  `usage:${userId}:${feature}:${resetsAt}`

const getQuota = (feature: MeteredFeature, used: number) => ({
  max: FREE_WEEKLY_LIMITS[feature],
  resetAt: new Date(usageResetsAt()),
  used,
})

const increment = Effect.fn(function* increment(
  userId: string,
  feature: MeteredFeature
) {
  const redis = yield* Redis
  const resetsAt = usageResetsAt()
  const key = getKey(userId, feature, resetsAt)
  const [used] = yield* Effect.promise(() =>
    redis.multi().incr(key).expireAt(key, new Date(resetsAt)).exec()
  )
  return {
    release: Effect.promise(() => redis.decr(key)),
    used: Number(used),
  }
})

export const usage = {
  get: Effect.fn(function* get(
    { permissions, user }: UsageContext,
    feature: MeteredFeature
  ) {
    if (permissions.check(unlimitedPermission[feature])) {
      return null
    }
    const redis = yield* Redis
    const used = yield* Effect.promise(() =>
      redis.get(getKey(user.id, feature, usageResetsAt()))
    )
    return getQuota(feature, Number(used))
  }),
  /** Free takes the unit before `run` starts, so parallel calls cannot pass the limit, and gets it back when `run` fails, is interrupted or calls `skipCount`; unlimited is held to the AI budget and credits instead, in one of the user's Tamery-paid slots (it always runs on Tamery). */
  metered: Effect.fn(function* metered<A>(
    context: UsageContext,
    feature: keyof typeof limitReachedMessage,
    run: (skipCount: () => void) => Promise<A>
  ) {
    const { permissions, user } = context
    let counts = true
    const call = Effect.promise(() =>
      run(() => {
        counts = false
      })
    )
    if (permissions.check(unlimitedPermission[feature])) {
      if (!(yield* payForAi(context))) {
        return yield* Effect.fail(
          new ORPCError('AI_BUDGET_SPENT', aiBudgetErrors.AI_BUDGET_SPENT)
        )
      }
      return yield* credits.inPaidSlot(user.id, call)
    }
    const { release, used } = yield* increment(user.id, feature)
    if (used > FREE_WEEKLY_LIMITS[feature]) {
      yield* release
      return yield* Effect.fail(
        new ORPCError('TOO_MANY_REQUESTS', {
          message: limitReachedMessage[feature],
        })
      )
    }
    return yield* call.pipe(
      Effect.onExit((exit) =>
        Exit.isFailure(exit) || !counts ? release : Effect.void
      )
    )
  }),
  record: Effect.fn(function* record(
    { permissions, user }: UsageContext,
    feature: MeteredFeature
  ) {
    if (permissions.check(unlimitedPermission[feature])) {
      return null
    }
    const { used } = yield* increment(user.id, feature)
    return getQuota(feature, used)
  }),
}
