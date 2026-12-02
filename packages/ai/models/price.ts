import type { LanguageModelUsage } from 'ai'
import { Effect, Option, Schema } from 'effect'
import { memoize } from 'memoza'

const PRICES_MAX_AGE_MS = 24 * 60 * 60 * 1000
const PRICES_STALE_MS = 7 * PRICES_MAX_AGE_MS
const PRICES_TIMEOUT_MS = 10_000

const pricesCache = (name: string) => ({
  maxAge: PRICES_MAX_AGE_MS,
  onError: (error: unknown) =>
    Effect.runFork(Effect.logWarning(`${name} prices refresh failed`, error)),
  stale: PRICES_STALE_MS,
})

const LITELLM_PRICES_URL =
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json'

export const fetchPrices = memoize(async () => {
  const response = await fetch(LITELLM_PRICES_URL, {
    signal: AbortSignal.timeout(PRICES_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`LiteLLM prices fetch failed: ${response.status}`)
  }
  return response.json() as Promise<
    Record<
      string,
      {
        cache_creation_input_token_cost?: number
        cache_read_input_token_cost?: number
        input_cost_per_token?: number
        output_cost_per_token?: number
      }
    >
  >
}, pricesCache('LiteLLM'))

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models'

// WARN(engine): OpenRouter marks a variable rate as "-1"; a rate that is not a finite non-negative decimal makes the price unknown, never 0 or negative.
const Rate = Schema.Trimmed.check(Schema.isNonEmpty())
  .pipe(Schema.decodeTo(Schema.FiniteFromString))
  .check(Schema.isGreaterThanOrEqualTo(0))

const OpenRouterRate = Schema.Struct({
  completion: Rate,
  input_cache_read: Schema.optional(Rate),
  input_cache_write: Schema.optional(Rate),
  prompt: Rate,
})

const OpenRouterPricing = Schema.Struct({
  ...OpenRouterRate.fields,
  overrides: Schema.optional(
    Schema.Array(
      Schema.Struct({
        ...OpenRouterRate.fields,
        min_prompt_tokens: Schema.optional(Schema.Number),
        utc_days: Schema.optional(Schema.Array(Schema.String)),
        utc_end: Schema.optional(Schema.Number),
        utc_start: Schema.optional(Schema.Number),
      })
    )
  ),
})

const decodeOpenRouterModels = Schema.decodeUnknownSync(
  Schema.Struct({
    data: Schema.Array(
      Schema.Struct({
        created: Schema.optional(Schema.Unknown),
        id: Schema.String,
        pricing: Schema.Unknown,
        supported_parameters: Schema.optional(Schema.Array(Schema.String)),
      })
    ),
  })
)

const decodePricing = Schema.decodeUnknownOption(OpenRouterPricing)

const decodeCreated = Schema.decodeUnknownOption(Schema.Number)

export const fetchOpenRouterPrices = memoize(async () => {
  const response = await fetch(OPENROUTER_MODELS_URL, {
    signal: AbortSignal.timeout(PRICES_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`OpenRouter models fetch failed: ${response.status}`)
  }
  const { data } = decodeOpenRouterModels(await response.json())
  return new Map(data.map((model) => [model.id, model]))
}, pricesCache('OpenRouter'))

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

// WARN(engine): OpenRouter overrides apply by UTC weekday, a UTC HHMM window that may wrap past midnight, or prompt size; all named must hold, highest prompt size wins.
const activePricing = (
  pricing: typeof OpenRouterPricing.Type,
  at: Date,
  promptTokens: number
) => {
  const now = at.getUTCHours() * 100 + at.getUTCMinutes()
  const day = WEEKDAYS[at.getUTCDay()] ?? ''
  return (
    pricing.overrides
      ?.filter(
        ({ min_prompt_tokens = 0, utc_days, utc_end, utc_start }) =>
          promptTokens >= min_prompt_tokens &&
          (utc_days?.includes(day) ?? true) &&
          (utc_start === undefined ||
            utc_end === undefined ||
            (utc_start <= utc_end
              ? now >= utc_start && now < utc_end
              : now >= utc_start || now < utc_end))
      )
      .toSorted(
        (a, b) => (b.min_prompt_tokens ?? 0) - (a.min_prompt_tokens ?? 0)
      )
      .at(0) ?? pricing
  )
}

const openRouterCatalog = Effect.tryPromise(() => fetchOpenRouterPrices()).pipe(
  Effect.orElseSucceed(() => null)
)

const openRouterModel = (
  catalog: Effect.Success<typeof openRouterCatalog>,
  modelId: string
) => {
  const model = catalog?.get(modelId.replace(/:.*$/u, ''))
  return {
    created: Option.getOrNull(decodeCreated(model?.created)),
    pricing: Option.getOrUndefined(decodePricing(model?.pricing)),
  }
}

const openRouterPrice = Effect.fn(function* openRouterPrice(
  modelId: string,
  promptTokens: number,
  at: Date
) {
  const { pricing } = openRouterModel(yield* openRouterCatalog, modelId)
  if (!pricing) {
    return null
  }
  const active = activePricing(pricing, at, promptTokens)
  return {
    cache_creation_input_token_cost: active.input_cache_write ?? active.prompt,
    cache_read_input_token_cost: active.input_cache_read ?? 0,
    input_cost_per_token: active.prompt,
    output_cost_per_token: active.completion,
  }
})

const PER_MILLION = 1_000_000
const LISTING_TIMEOUT_MS = 2000

// WARN(contract): Never blocks the model list on OpenRouter: past the timeout every price is null while the fetch keeps filling the cache.
export const getModelListing = Effect.fn(function* getModelListing(
  at = new Date()
) {
  const catalog = yield* openRouterCatalog.pipe(
    Effect.timeoutOption(LISTING_TIMEOUT_MS),
    Effect.map(Option.getOrNull)
  )
  return (modelId: string) => {
    const { created, pricing } = openRouterModel(catalog, modelId)
    const active = pricing && activePricing(pricing, at, 0)
    return {
      created,
      price: active
        ? {
            cacheRead:
              active.input_cache_read === undefined
                ? null
                : active.input_cache_read * PER_MILLION,
            input: active.prompt * PER_MILLION,
            output: active.completion * PER_MILLION,
          }
        : null,
    }
  }
})

export const getModelCost = Effect.fn(function* getModelCost(
  modelId: string,
  usage: LanguageModelUsage,
  at = new Date()
) {
  const prices = yield* Effect.tryPromise(() => fetchPrices()).pipe(
    Effect.orElseSucceed(() => null)
  )
  const id = modelId.replace(/^~/u, '').replace(/:.*$/u, '')
  const name = id.split('/').at(-1) ?? id
  // WARN(engine): LiteLLM keys `anthropic/claude-opus-5.5` as `claude-opus-5-5`, `x-ai/grok-4.7` as `xai/grok-4.7` and `google/gemini-4-argon` as `gemini/gemini-4-argon`.
  const price =
    [
      `openrouter/${id}`,
      id,
      id.replace(/^[^/]+/u, (provider) => provider.replaceAll('-', '')),
      name,
      `gemini/${name}`,
      name.replaceAll('.', '-'),
      name.replace(/-\d{8}$/u, ''),
    ]
      .map((key) => prices?.[key])
      .find(Boolean) ??
    (yield* openRouterPrice(modelId, usage.inputTokens ?? 0, at))

  if (!price) {
    return null
  }

  const { cacheReadTokens = 0, cacheWriteTokens = 0 } = usage.inputTokenDetails

  // WARN(engine): A LiteLLM hit bills base per-token prices and skips `*_above_272k_tokens` (GPT-6.2 Sol, Astra, GPT-6 Luna), undercounting prompts past 272K.
  return (
    (usage.inputTokenDetails.noCacheTokens ??
      (usage.inputTokens ?? 0) - cacheReadTokens - cacheWriteTokens) *
      (price.input_cost_per_token ?? 0) +
    cacheReadTokens * (price.cache_read_input_token_cost ?? 0) +
    cacheWriteTokens * (price.cache_creation_input_token_cost ?? 0) +
    (usage.outputTokens ?? 0) * (price.output_cost_per_token ?? 0)
  )
})
