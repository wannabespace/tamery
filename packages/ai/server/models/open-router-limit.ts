import { Effect, Redacted, Schema } from 'effect'

import { ProviderRefused } from '../../errors'
import { providerCall, toProviderError } from '../../provider-error'

const KEY_URL = 'https://openrouter.ai/api/v1/key'
const TIMEOUT_MS = 10_000

const decodeKey = Schema.decodeUnknownEffect(
  Schema.Struct({
    data: Schema.Struct({
      limit: Schema.NullOr(Schema.Finite),
      limit_remaining: Schema.NullOr(Schema.Finite),
      usage_monthly: Schema.Finite,
    }),
  })
)

export const openRouterLimit = Effect.fn(function* openRouterLimit(
  apiKey: string
) {
  const response = yield* providerCall(() =>
    fetch(KEY_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  )
  if (!response.ok) {
    return yield* Effect.fail(
      new ProviderRefused({
        cause: Redacted.make(response.statusText),
        status: response.status,
        type: 'OpenRouterKeyRefused',
      })
    )
  }
  const { data } = yield* decodeKey(yield* providerCall(() => response.json()))
  return {
    limit:
      data.limit === null || data.limit_remaining === null
        ? null
        : { remaining: data.limit_remaining, total: data.limit },
    spentThisMonth: data.usage_monthly,
  }
}, Effect.mapError(toProviderError))
