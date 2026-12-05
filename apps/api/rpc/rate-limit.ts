import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import {
  IpRateLimit,
  RateLimit,
  UserRateLimit,
} from '@tamery/api-contract/middleware'
import { TooManyRequests } from '@tamery/shared/errors/http'
import { Context, Duration, Effect, Layer, Option } from 'effect'
import { RateLimiter } from 'effect/persistence'

export const consumeRateLimit = Effect.fn(function* consumeRateLimit(
  annotations: Context.Context<never>,
  id: string | null | undefined
) {
  const limit = Context.getOption(annotations, RateLimit)
  if (Option.isNone(limit) || id === undefined) {
    return
  }
  const limiter = yield* RateLimiter.RateLimiter
  yield* limiter
    .consume({
      key: `${limit.value.key}:${id ?? 'unknown'}`,
      limit: limit.value.limit,
      window: limit.value.window,
    })
    .pipe(
      Effect.catchReason(
        'RateLimiterError',
        'RateLimitExceeded',
        (exceeded) =>
          Effect.fail(
            new TooManyRequests({
              reset: Date.now() + Duration.toMillis(exceeded.retryAfter),
            })
          ),
        (reason) => Effect.die(reason)
      )
    )
})

export const ipRateLimitLayer = Layer.effect(
  IpRateLimit,
  Effect.gen(function* makeIpRateLimit() {
    const limiter = yield* RateLimiter.RateLimiter
    return (effect, { rpc }) =>
      Effect.gen(function* ipRateLimit() {
        const { clientIp } = yield* RequestInfo
        yield* consumeRateLimit(rpc.annotations, clientIp).pipe(
          Effect.provideService(RateLimiter.RateLimiter, limiter)
        )
        return yield* effect
      })
  })
)

export const userRateLimitLayer = Layer.effect(
  UserRateLimit,
  Effect.gen(function* makeUserRateLimit() {
    const limiter = yield* RateLimiter.RateLimiter
    return (effect, { rpc }) =>
      Effect.gen(function* userRateLimit() {
        const { user } = yield* CurrentSession
        yield* consumeRateLimit(rpc.annotations, user.id).pipe(
          Effect.provideService(RateLimiter.RateLimiter, limiter)
        )
        return yield* effect
      })
  })
)
