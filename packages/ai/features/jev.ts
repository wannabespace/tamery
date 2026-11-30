import { APICallError } from 'ai'
import { Effect, Schema } from 'effect'

import { env } from '../env'
import { providerCall, toProviderError } from '../provider-error'
import type { AiUsageRecord } from '../usage/record'

const DECISIONS_URL = 'https://openrouter.ai/api/alpha/decisions'
export const JEV_MODEL = 'typesafe/jev-1.14'
const JEV_TIMEOUT_MS = 5000

const decodeJevResponse = Schema.decodeUnknownEffect(
  Schema.Struct({
    answers: Schema.Record(Schema.String, Schema.ObjectKeyword),
    model: Schema.String,
    usage: Schema.Struct({
      cost: Schema.Number,
      input_tokens: Schema.Number,
      output_tokens: Schema.Number,
    }),
  })
)

export type JevUsage = Pick<
  AiUsageRecord,
  'cost' | 'inputTokens' | 'model' | 'outputTokens'
>

export const askJev = Effect.fn(function* askJev(data: {
  apiKey?: string
  onUsage: (usage: JevUsage) => Effect.Effect<void>
  questions: Record<string, object>
  signal?: AbortSignal
  state: Record<string, string>
}) {
  const response = yield* providerCall(() =>
    fetch(DECISIONS_URL, {
      body: JSON.stringify({
        model: JEV_MODEL,
        questions: data.questions,
        state: data.state,
      }),
      headers: {
        Authorization: `Bearer ${data.apiKey ?? env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      method: 'POST',
      signal: AbortSignal.any([
        AbortSignal.timeout(JEV_TIMEOUT_MS),
        ...(data.signal ? [data.signal] : []),
      ]),
    })
  )
  if (!response.ok) {
    return yield* Effect.fail(
      toProviderError(
        new APICallError({
          message: `Jev answered ${response.status}`,
          requestBodyValues: {},
          statusCode: response.status,
          url: DECISIONS_URL,
        })
      )
    )
  }
  const jev = yield* decodeJevResponse(
    yield* providerCall(() => response.json())
  )
  yield* data.onUsage({
    cost: jev.usage.cost,
    inputTokens: jev.usage.input_tokens,
    model: jev.model,
    outputTokens: jev.usage.output_tokens,
  })
  return jev.answers
}, Effect.mapError(toProviderError))
