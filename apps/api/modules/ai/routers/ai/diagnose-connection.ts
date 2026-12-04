import { diagnoseConnection as diagnose } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { Effect, Schema, SchemaTransformation } from 'effect'

import { AiUsage } from '~/modules/billing'
import { authMiddleware, orpc, keyedRateLimitMiddleware } from '~/orpc'

import { providerFailed } from '../../provider-failed'

// WARN(security): The client redacts too, but no client may send a secret on to the model provider.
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
  .use(
    keyedRateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 30,
      prefix: 'ai-diagnose-connection:',
      window: '1 hour',
    })
  )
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
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Explain with AI failed. Try again.' },
  })
  .effect(function* diagnoseConnectionHandler({
    context,
    errors,
    input: { error, ...settings },
    signal,
  }) {
    const aiUsage = yield* AiUsage
    return yield* diagnose({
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
    }).pipe(
      Effect.orDie,
      providerFailed('connection diagnosis', errors.INTERNAL_SERVER_ERROR)
    )
  })
