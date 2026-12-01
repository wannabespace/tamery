import {
  isPublicEndpoint,
  PRIVATE_ENDPOINT_MESSAGE,
  verifyAiKey,
} from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import {
  AGENT_FAMILY_NAMES,
  AI_KEY_PROVIDERS,
} from '@tamery/shared/ai-provider'
import { objectEntries } from '@tamery/shared/utils'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

const text = (max: number) =>
  Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(max))

export const add = orpc
  .use(authMiddleware)
  .input(
    Schema.Union([
      Schema.Struct({
        key: text(500),
        kind: Schema.Literals(
          objectEntries(AI_KEY_PROVIDERS).map(([provider]) => provider)
        ),
      }),
      Schema.Struct({
        baseUrl: text(500),
        key: Schema.NullOr(text(500)),
        kind: Schema.Literal('endpoint'),
        model: text(200),
      }),
      Schema.Struct({
        agentId: Schema.String.check(Schema.isUUID(7)),
        family: Schema.NullOr(Schema.Literals(AGENT_FAMILY_NAMES)),
        kind: Schema.Literal('agent'),
        name: text(200),
      }),
    ])
  )
  .errors({
    BAD_REQUEST: {
      message: 'The provider refused this key. Check it and try again.',
    },
    CONFLICT: {
      message: 'Your list holds as many providers as it can. Remove one first.',
    },
    PRIVATE_ENDPOINT: { message: PRIVATE_ENDPOINT_MESSAGE },
  })
  .effect(function* addHandler({ context, errors, input }) {
    const aiProviders = yield* AiProviders
    if (input.kind === 'agent') {
      const added = yield* aiProviders.add(context.user.id, {
        agentId: input.agentId,
        baseUrl: null,
        family: input.family,
        key: null,
        kind: 'agent',
        model: null,
        name: input.name,
      })
      if (!added) {
        return yield* Effect.fail(errors.CONFLICT())
      }
      return
    }
    const key =
      input.kind === 'endpoint'
        ? { ...input, provider: input.kind }
        : { key: input.key, provider: input.kind }
    if (
      key.provider === 'endpoint' &&
      !(yield* Effect.promise(() => isPublicEndpoint(key.baseUrl)))
    ) {
      return yield* Effect.fail(errors.PRIVATE_ENDPOINT())
    }
    yield* verifyAiKey(key).pipe(
      Effect.catch((error) =>
        Effect.andThen(
          logProviderError('ai provider verification', error),
          Effect.fail(errors.BAD_REQUEST())
        )
      )
    )
    const added = yield* aiProviders.add(context.user.id, {
      agentId: null,
      baseUrl: key.provider === 'endpoint' ? key.baseUrl : null,
      family: null,
      key: key.key,
      kind: input.kind,
      model: key.provider === 'endpoint' ? key.model : null,
      name: null,
    })
    if (!added) {
      return yield* Effect.fail(errors.CONFLICT())
    }
  })
