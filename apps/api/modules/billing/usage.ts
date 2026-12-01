import { NodeRedis } from '@effect/platform-node'
import type { WeeklyLimitedFeature } from '@tamery/shared/errors/billing'
import {
  AiBudgetSpent,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import type { MeteredFeature } from '@tamery/shared/usage'
import { FREE_WEEKLY_LIMITS, usageResetsAt } from '@tamery/shared/usage'
import { Context, Effect, Exit, Layer } from 'effect'

import type { Permission } from '~/orpc/permissions'
import { permissions } from '~/orpc/permissions'

import { AiProviders } from './ai-providers'
import { Credits } from './credits'

const unlimitedPermission = {
  complete: 'ai.query.completeUnlimited',
  filters: 'ai.filter.unlimited',
  mcp: 'mcp.unlimited',
} as const satisfies Record<MeteredFeature, Permission>

const getKey = (userId: string, feature: MeteredFeature, resetsAt: number) =>
  `usage:${userId}:${feature}:${resetsAt}`

const getQuota = (feature: MeteredFeature, used: number) => ({
  max: FREE_WEEKLY_LIMITS[feature],
  resetAt: new Date(usageResetsAt()),
  used,
})

const make = Effect.gen(function* makeUsage() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const credits = yield* Credits
  const aiProviders = yield* AiProviders

  const increment = Effect.fn(function* increment(
    userId: string,
    feature: MeteredFeature
  ) {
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

  return {
    get: Effect.fn(function* get(userId: string, feature: MeteredFeature) {
      if (yield* permissions.checkOrDie(unlimitedPermission[feature])) {
        return null
      }
      const used = yield* Effect.promise(() =>
        redis.get(getKey(userId, feature, usageResetsAt()))
      )
      return getQuota(feature, Number(used))
    }),
    metered: Effect.fn(function* metered<A>(
      context: Parameters<typeof aiProviders.payFor>[0],
      feature: WeeklyLimitedFeature,
      run: (skipCount: () => void) => Effect.Effect<A>
    ) {
      let counts = true
      const call = Effect.suspend(() =>
        run(() => {
          counts = false
        })
      )
      if (yield* permissions.checkOrDie(unlimitedPermission[feature])) {
        if (!(yield* aiProviders.payFor(context))) {
          return yield* Effect.fail(new AiBudgetSpent())
        }
        return yield* credits.inPaidSlot(context.user.id, call)
      }
      return yield* Effect.acquireUseRelease(
        increment(context.user.id, feature),
        ({ used }) =>
          used > FREE_WEEKLY_LIMITS[feature]
            ? Effect.fail(new WeeklyLimitReached(feature))
            : call,
        ({ release }, exit) =>
          Exit.isFailure(exit) || !counts ? release : Effect.void
      )
    }),
    record: Effect.fn(function* record(
      userId: string,
      feature: MeteredFeature
    ) {
      if (yield* permissions.checkOrDie(unlimitedPermission[feature])) {
        return null
      }
      const { used } = yield* increment(userId, feature)
      return getQuota(feature, used)
    }),
  }
})

export class Usage extends Context.Service<
  Usage,
  Effect.Success<typeof make>
>()('billing/Usage') {
  static readonly layer = Layer.effect(this, make)
}
