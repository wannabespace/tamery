import { csvParse } from 'd3-dsv'
import { Effect, Option, Schema } from 'effect'
import { memoize } from 'memoza'

import { chatModels } from './list'
import { dailyCache, FETCH_TIMEOUT_MS, LISTING_TIMEOUT_MS } from './price'

export const ECI_URL = 'https://epoch.ai/data/eci_scores.csv'

const decodeScore = Schema.decodeUnknownOption(
  Schema.Struct({
    eci: Schema.Trimmed.check(Schema.isNonEmpty()).pipe(
      Schema.decodeTo(Schema.FiniteFromString)
    ),
    Model: Schema.String,
  })
)

export const fetchCapabilities = memoize(async () => {
  const response = await fetch(ECI_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`Epoch AI scores fetch failed: ${response.status}`)
  }
  const scores = new Map(
    csvParse(await response.text()).flatMap((row) =>
      Option.match(decodeScore(row), {
        onNone: () => [],
        onSome: ({ eci, Model }) => [[Model, eci] as const],
      })
    )
  )
  const missing = chatModels.flatMap((model) =>
    'eci' in model && !scores.has(model.eci) ? [model.eci] : []
  )
  if (missing.length > 0) {
    Effect.runFork(
      Effect.logWarning('Epoch AI scores miss mapped models', missing)
    )
  }
  return scores
}, dailyCache('Epoch AI scores'))

const capabilities = Effect.tryPromise(() => fetchCapabilities()).pipe(
  Effect.orElseSucceed(() => null)
)

export const getModelCapabilities = Effect.fn(function* getModelCapabilities() {
  const scores = yield* capabilities.pipe(
    Effect.timeoutOption(LISTING_TIMEOUT_MS),
    Effect.map(Option.getOrNull)
  )
  return (modelId: string) => {
    const model = chatModels.find(({ id }) => id === modelId)
    return (model && 'eci' in model ? scores?.get(model.eci) : null) ?? null
  }
})
