import { TooManyRequests } from '@tamery/shared/errors/http'
import { Duration, Effect } from 'effect'
import { RateLimiter } from 'effect/persistence'

export const rateLimit = Effect.fn(function* rateLimit(options: {
  key: string
  limit: number
  window: Duration.Input
}) {
  const limiter = yield* RateLimiter.RateLimiter
  yield* limiter.consume(options).pipe(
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
