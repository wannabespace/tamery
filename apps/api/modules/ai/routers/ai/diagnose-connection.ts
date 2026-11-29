import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { diagnoseConnection as diagnose } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { type } from 'arktype'
import { Effect } from 'effect'

import { redis } from '~/lib/redis'
import { AiUsage } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 30,
  prefix: 'ai-diagnose-connection:',
  window: 60 * 60 * 1000,
})

// WARN: The client redacts too, but no client may send a secret on to the model provider.
const redacted = (length: number) =>
  type('string').pipe((value) => redactSecrets(value).slice(0, length))

export const diagnoseConnection = orpc
  .use(authMiddleware)
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .input(
    type({
      error: redacted(4000),
      hostKind: 'string <= 100',
      options: redacted(2000),
      passwordSet: 'boolean',
      port: 'string <= 10',
      sshEnabled: 'boolean',
      type: type.valueOf(ConnectionType).or('null'),
      userSet: 'boolean',
    })
  )
  .effect(function* diagnoseConnectionHandler({
    context,
    input: { error, ...settings },
    signal,
  }) {
    const aiUsage = yield* AiUsage
    return yield* Effect.promise(() =>
      diagnose({
        error,
        settings: {
          ...settings,
          runtime: context.isDesktop ? 'desktop' : 'web',
        },
        signal,
        telemetry: aiUsage.telemetry({
          feature: AiFeature.DiagnoseConnection,
          ownKey: false,
          userId: context.user.id,
        }),
      })
    )
  })
