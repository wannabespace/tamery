import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { diagnoseConnection as diagnose } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { Effect, Schema, SchemaTransformation } from 'effect'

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
  Schema.String.pipe(
    Schema.decodeTo(
      Schema.String,
      SchemaTransformation.transform({
        decode: (value) => redactSecrets(value).slice(0, length),
        encode: (value) => value,
      })
    )
  )

export const diagnoseConnection = orpc
  .use(authMiddleware)
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .input(
    Schema.Struct({
      error: redacted(4000),
      hostKind: Schema.String.check(Schema.isMaxLength(100)),
      options: redacted(2000),
      passwordSet: Schema.Boolean,
      port: Schema.String.check(Schema.isMaxLength(10)),
      sshEnabled: Schema.Boolean,
      type: Schema.NullOr(Schema.Enum(ConnectionType)),
      userSet: Schema.Boolean,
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
