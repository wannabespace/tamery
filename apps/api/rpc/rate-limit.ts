import { TooManyRequests } from '@tamery/shared/errors/http'
import { Context, Duration, Effect, Option } from 'effect'
import { RateLimiter } from 'effect/persistence'

import { RateLimit } from './middleware'

export const consumeRateLimit = Effect.fn(function* consumeRateLimit(
  annotations: Context.Context<never>,
  ids: { readonly ip?: string | null; readonly user?: string }
) {
  const limit = Context.getOption(annotations, RateLimit)
  const id = Option.isSome(limit) ? ids[limit.value.by] : undefined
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
