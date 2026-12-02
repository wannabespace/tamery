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
    BAD_GATEWAY: { message: 'Could not reach the provider. Try again.' },
    BAD_REQUEST: {
      message: 'The provider refused this key. Check it and try again.',
    },
    CONFLICT: {
      message: 'Your list holds as many providers as it can. Remove one first.',
    },
    PRIVATE_ENDPOINT: { message: PRIVATE_ENDPOINT_MESSAGE },
    UNPROCESSABLE_CONTENT: {
      message:
        'The endpoint did not accept this address or model. Check them and try again.',
    },
  })
  .effect(function* addHandler({ context, errors, input }) {
    if (
      input.kind === 'endpoint' &&
      !(yield* isPublicEndpoint(input.baseUrl))
    ) {
      return yield* Effect.fail(errors.PRIVATE_ENDPOINT())
    }
    if (input.kind !== 'agent') {
      yield* verifyAiKey(
        input.kind === 'endpoint'
          ? { ...input, provider: input.kind }
          : { key: input.key, provider: input.kind }
      ).pipe(
        Effect.catch((error) => {
          const status = error._tag === 'ProviderRefused' ? error.status : null
          let code: 'BAD_GATEWAY' | 'BAD_REQUEST' | 'UNPROCESSABLE_CONTENT' =
            'BAD_GATEWAY'
          if (status === 401 || status === 403) {
            code = 'BAD_REQUEST'
          } else if (status && input.kind === 'endpoint') {
            code = 'UNPROCESSABLE_CONTENT'
          }
          return Effect.andThen(
            logProviderError('ai provider verification', error),
            Effect.fail(errors[code]())
          )
        })
      )
    }
    const aiProviders = yield* AiProviders
    const added = yield* aiProviders.add(context.user.id, {
      agentId: null,
      baseUrl: null,
      family: null,
      key: null,
      model: null,
      name: null,
      ...input,
    })
    if (!added) {
      return yield* Effect.fail(errors.CONFLICT())
    }
  })
