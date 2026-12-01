import { NodeRedis } from '@effect/platform-node'
import type { WeeklyLimitedFeature } from '@tamery/shared/errors/billing'
import {
  AiBudgetSpent,
  FreeChatSpent,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import type { MeteredFeature } from '@tamery/shared/usage'
import {
  FREE_CHAT_TURNS_PER_DAY,
  FREE_WEEKLY_LIMITS,
  freeChatResetsAt,
  usageResetsAt,
} from '@tamery/shared/usage'
import { Context, Effect, Exit, Layer } from 'effect'

import type { Permission } from '~/orpc/permissions'
import { permissions } from '~/orpc/permissions'
import { ApiConfig } from '~/platform/config'

import { AiProviders } from './ai-providers'
import { Credits } from './credits'

const unlimitedPermission = {
  complete: 'ai.query.completeUnlimited',
  filters: 'ai.filter.unlimited',
  mcp: 'mcp.unlimited',
} as const satisfies Record<MeteredFeature, Permission>

const FREE_CHAT_DAILY_BUDGET_USD = 50

const getKey = (userId: string, feature: MeteredFeature, resetsAt: number) =>
  `usage:${userId}:${feature}:${resetsAt}`

const getFreeChatKey = (userId: string, resetsAt: number) =>
  `free-chat:${userId}:${resetsAt}`

const getQuota = (feature: MeteredFeature, used: number) => ({
  max: FREE_WEEKLY_LIMITS[feature],
  resetAt: new Date(usageResetsAt()),
  used,
})

const make = Effect.gen(function* makeUsage() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const credits = yield* Credits
  const aiProviders = yield* AiProviders
  const config = yield* ApiConfig
  const freeChatBudget =
    config.FREE_CHAT_DAILY_BUDGET_USD ?? FREE_CHAT_DAILY_BUDGET_USD

  const increment = Effect.fn(function* increment(
    key: string,
    resetsAt: number
  ) {
    const [used] = yield* Effect.promise(() =>
      redis.multi().incr(key).expireAt(key, new Date(resetsAt)).exec()
    )
    return {
      release: Effect.asVoid(Effect.promise(() => redis.decr(key))),
      used: Number(used),
    }
  })

  const incrementWeekly = (userId: string, feature: MeteredFeature) => {
    const resetsAt = usageResetsAt()
    return increment(getKey(userId, feature, resetsAt), resetsAt)
  }

  const isFreeChatPaused = credits.freeChatSpent.pipe(
    Effect.map((spent) => spent >= freeChatBudget)
  )

  return {
    freeChat: Effect.fn(function* freeChat(
      context: Parameters<typeof aiProviders.payable>[0]
    ) {
      const rows = yield* aiProviders.payable(context)
      if (!rows.some(({ free }) => free)) {
        return null
      }
      const resetsAt = freeChatResetsAt()
      const [used, paused] = yield* Effect.all(
        [
          Effect.promise(() =>
            redis.get(getFreeChatKey(context.user.id, resetsAt))
          ),
          isFreeChatPaused,
        ],
        { concurrency: 'unbounded' }
      )
      return {
        max: FREE_CHAT_TURNS_PER_DAY,
        paused,
        resetAt: new Date(resetsAt),
        used: Math.min(Number(used), FREE_CHAT_TURNS_PER_DAY),
      }
    }),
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
        incrementWeekly(context.user.id, feature),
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
      const { used } = yield* incrementWeekly(userId, feature)
      return getQuota(feature, used)
    }),
    /** WARN(race): Counts the reply before it runs, so parallel turns cannot pass the limit; succeeds with the effect that gives it back. */
    takeFreeChat: Effect.fn(function* takeFreeChat(userId: string) {
      if (yield* isFreeChatPaused) {
        return yield* Effect.fail(new FreeChatSpent('paused'))
      }
      const resetsAt = freeChatResetsAt()
      const { release, used } = yield* increment(
        getFreeChatKey(userId, resetsAt),
        resetsAt
      )
      if (used <= FREE_CHAT_TURNS_PER_DAY) {
        return release
      }
      yield* release
      return yield* Effect.fail(new FreeChatSpent('used'))
    }),
  }
})

export class Usage extends Context.Service<
  Usage,
  Effect.Success<typeof make>
>()('billing/Usage') {
  static readonly layer = Layer.effect(this, make)
}
