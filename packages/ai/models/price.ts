import type { LanguageModelUsage } from 'ai'
import { Effect } from 'effect'
import { memoize } from 'memoza'

const LITELLM_PRICES_URL =
  'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json'

export const fetchPrices = memoize(
  async () => {
    const response = await fetch(LITELLM_PRICES_URL)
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
  },
  { maxAge: 24 * 60 * 60 * 1000, stale: true }
)

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models'

interface OpenRouterRate {
  completion: string
  input_cache_read?: string
  input_cache_write?: string
  prompt: string
}

interface OpenRouterPricing extends OpenRouterRate {
  overrides?: (OpenRouterRate & { utc_end: number; utc_start: number })[]
}

export const fetchOpenRouterPrices = memoize(
  async () => {
    const response = await fetch(OPENROUTER_MODELS_URL)
    if (!response.ok) {
      throw new Error(`OpenRouter models fetch failed: ${response.status}`)
    }
    const { data } = (await response.json()) as {
      data?: {
        id: string
        pricing: OpenRouterPricing
      }[]
    }
    return new Map((data ?? []).map(({ id, pricing }) => [id, pricing]))
  },
  { maxAge: 24 * 60 * 60 * 1000, stale: true }
)

// WARN: OpenRouter bills some models by time of day: an override's window is UTC HHMM and may wrap past midnight.
const activePricing = (pricing: OpenRouterPricing, at: Date) => {
  const now = at.getUTCHours() * 100 + at.getUTCMinutes()
  const active =
    pricing.overrides?.find(({ utc_end, utc_start }) =>
      utc_start <= utc_end
        ? now >= utc_start && now < utc_end
        : now >= utc_start || now < utc_end
    ) ?? pricing
  return {
    cache_creation_input_token_cost: Number(
      active.input_cache_write ?? active.prompt
    ),
    cache_read_input_token_cost: Number(active.input_cache_read ?? 0),
    input_cost_per_token: Number(active.prompt),
    output_cost_per_token: Number(active.completion),
  }
}

const openRouterPrice = Effect.fn(function* openRouterPrice(modelId: string) {
  const catalog = yield* Effect.promise(() =>
    fetchOpenRouterPrices().catch(() => null)
  )
  const pricing = catalog?.get(modelId.replace(/:.*$/u, ''))
  return pricing ? activePricing(pricing, new Date()) : null
})

export const getModelCost = Effect.fn(function* getModelCost(
  modelId: string,
  usage: LanguageModelUsage
) {
  const prices = yield* Effect.promise(() => fetchPrices().catch(() => null))
  const id = modelId.replace(/^~/u, '').replace(/:.*$/u, '')
  const name = id.split('/').at(-1) ?? id
  // WARN: LiteLLM keys OpenRouter's `anthropic/claude-opus-5.5` as `claude-opus-5-5`, `x-ai/grok-4.7` as `xai/grok-4.7` and `google/gemini-4-argon` as `gemini/gemini-4-argon`.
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
      .find(Boolean) ?? (yield* openRouterPrice(modelId))

  if (!price) {
    return null
  }

  const { cacheReadTokens = 0, cacheWriteTokens = 0 } = usage.inputTokenDetails

  return (
    (usage.inputTokenDetails.noCacheTokens ?? 0) *
      (price.input_cost_per_token ?? 0) +
    cacheReadTokens * (price.cache_read_input_token_cost ?? 0) +
    cacheWriteTokens * (price.cache_creation_input_token_cost ?? 0) +
    (usage.outputTokens ?? 0) * (price.output_cost_per_token ?? 0)
  )
})
