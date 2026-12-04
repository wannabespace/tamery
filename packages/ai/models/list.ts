import { openrouter } from '@openrouter/ai-sdk-provider'
import { createRetryableModel } from 'ai-retry/language-model'
import { Schema } from 'effect'

import type { ChatEffort, ChatModelTier } from './settings'
import {
  CHAT_EFFORTS,
  COMPACT_SHARE,
  DEFAULT_CHAT_EFFORT,
  MIN_COMPACT_AT,
} from './settings'

interface ChatModel {
  cheap?: true
  context: number
  defaultEffort?: ChatEffort
  /** WARN(contract): Epoch AI's exact `Model` name for this version in `ECI_URL`; a new version needs its own, or it ranks with the unscored. */
  eci?: string
  efforts?: readonly ChatEffort[]
  id: string
  name: string
  provider: string
  /** WARN(contract): Picks store this, never `id`, and follow each new version unasked; a pricier one, or a new `tier` or `cheap`, is a new series. */
  series: string
  tier: ChatModelTier
}

/** WARN(contract): Each id is an OpenRouter id taking tools and `reasoning` (`economics` checks); `context`, `efforts` from its catalog, one effort without `reasoning_effort`. */
export const chatModels = [
  {
    id: 'anthropic/claude-opus-5.5',
    context: 1_000_000,
    eci: 'Claude Opus 5.5',
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    series: 'anthropic/claude-opus',
    tier: 'flagship',
  },
  {
    id: 'anthropic/claude-fable-5.2',
    context: 1_000_000,
    eci: 'Claude Fable 5.2',
    name: 'Claude Fable 5.2',
    provider: 'Anthropic',
    series: 'anthropic/claude-fable',
    tier: 'flagship',
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    context: 1_000_000,
    eci: 'Claude Sonnet 5.5',
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    series: 'anthropic/claude-sonnet',
    tier: 'balanced',
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    context: 1_000_000,
    eci: 'Claude Haiku 5.5',
    name: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    series: 'anthropic/claude-haiku',
    tier: 'fast',
  },
  {
    id: 'openai/gpt-6.2-astra',
    context: 1_050_000,
    eci: 'GPT-6.2 Astra',
    name: 'GPT-6.2 Astra',
    provider: 'OpenAI',
    series: 'openai/gpt-astra',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6.2-sol',
    context: 1_050_000,
    eci: 'GPT-6.2 Sol',
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    series: 'openai/gpt-sol',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6.1-terra',
    context: 1_050_000,
    eci: 'GPT-6.1 Terra',
    name: 'GPT-6.1 Terra',
    provider: 'OpenAI',
    series: 'openai/gpt-terra',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6-luna',
    context: 1_050_000,
    eci: 'GPT-6 Luna',
    name: 'GPT-6 Luna',
    provider: 'OpenAI',
    series: 'openai/gpt-luna',
    tier: 'fast',
  },
  {
    id: 'google/gemini-4-argon',
    context: 1_048_576,
    eci: 'Gemini 4 Argon',
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 4 Argon',
    provider: 'Google',
    series: 'google/gemini-argon',
    tier: 'flagship',
  },
  {
    id: 'google/gemini-4-carbon',
    context: 1_048_576,
    eci: 'Gemini 4 Carbon',
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 4 Carbon',
    provider: 'Google',
    series: 'google/gemini-carbon',
    tier: 'flagship',
  },
  {
    id: 'google/gemini-4-neon',
    context: 1_048_576,
    eci: 'Gemini 4 Neon',
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Gemini 4 Neon',
    provider: 'Google',
    series: 'google/gemini-neon',
    tier: 'balanced',
  },
  {
    id: 'google/gemini-4-hydrogen',
    context: 1_048_576,
    eci: 'Gemini 4 Hydrogen',
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Gemini 4 Hydrogen',
    provider: 'Google',
    series: 'google/gemini-hydrogen',
    tier: 'balanced',
  },
  {
    id: 'google/gemini-3.8-flash',
    context: 1_048_576,
    eci: 'Gemini 3.8 Flash',
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 3.8 Flash',
    provider: 'Google',
    series: 'google/gemini-flash',
    tier: 'fast',
  },
  {
    id: 'x-ai/grok-4.7',
    context: 500_000,
    eci: 'Grok 4.7',
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Grok 4.7',
    provider: 'xAI',
    series: 'x-ai/grok',
    tier: 'flagship',
  },
  {
    id: '~deepseek/deepseek-pro-latest',
    context: 1_048_576,
    defaultEffort: 'high',
    eci: 'DeepSeek V4 Pro 0813',
    efforts: ['low', 'high', 'max'],
    name: 'DeepSeek Pro',
    provider: 'DeepSeek',
    series: 'deepseek/deepseek-pro',
    tier: 'flagship',
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    context: 1_048_576,
    defaultEffort: 'high',
    eci: 'Kimi K3.1 Pro',
    efforts: ['low', 'high', 'max'],
    name: 'Kimi K3.1 Pro',
    provider: 'Moonshot',
    series: 'moonshotai/kimi-pro',
    tier: 'flagship',
  },
  {
    id: 'qwen/qwen4-max',
    context: 1_000_000,
    defaultEffort: 'high',
    eci: 'Qwen4-Max',
    efforts: ['low', 'high', 'xhigh'],
    name: 'Qwen4 Max',
    provider: 'Qwen',
    series: 'qwen/qwen-max',
    tier: 'flagship',
  },
  {
    id: 'z-ai/glm-5.4',
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'GLM 5.4',
    provider: 'Z.ai',
    series: 'z-ai/glm',
    tier: 'flagship',
  },
  {
    id: 'minimax/minimax-m4',
    context: 1_000_000,
    name: 'MiniMax M4',
    provider: 'MiniMax',
    series: 'minimax/minimax',
    tier: 'flagship',
  },
  {
    id: 'mistralai/mistral-large-4-0',
    context: 1_048_576,
    defaultEffort: 'high',
    eci: 'Mistral Large 4',
    efforts: ['high'],
    name: 'Mistral Large 4',
    provider: 'Mistral',
    series: 'mistralai/mistral-large',
    tier: 'flagship',
  },
  {
    id: 'z-ai/glm-5.3-flash',
    cheap: true,
    context: 1_048_576,
    defaultEffort: 'high',
    eci: 'GLM-5.3-Flash',
    efforts: ['low', 'high', 'max'],
    name: 'GLM 5.3 Flash',
    provider: 'Z.ai',
    series: 'z-ai/glm-flash',
    tier: 'fast',
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    cheap: true,
    context: 1_048_576,
    defaultEffort: 'high',
    eci: 'DeepSeek V4.1 Flash 1017',
    efforts: ['low', 'high', 'max'],
    name: 'DeepSeek V4.1 Flash',
    provider: 'DeepSeek',
    series: 'deepseek/deepseek-flash',
    tier: 'fast',
  },
  {
    id: 'particle-ai/particle-1',
    cheap: true,
    context: 1_048_576,
    efforts: ['low', 'medium', 'high'],
    name: 'Particle-1',
    provider: 'Particle',
    series: 'particle-ai/particle',
    tier: 'fast',
  },
  {
    id: 'minimax/minimax-m3.1-flash',
    cheap: true,
    context: 1_048_576,
    efforts: ['medium'],
    name: 'MiniMax M3.1 Flash',
    provider: 'MiniMax',
    series: 'minimax/minimax-flash',
    tier: 'fast',
  },
  {
    id: 'qwen/qwen3.8-flash',
    cheap: true,
    context: 1_000_000,
    efforts: ['medium'],
    name: 'Qwen3.8 Flash',
    provider: 'Qwen',
    series: 'qwen/qwen-flash',
    tier: 'fast',
  },
] as const satisfies readonly ChatModel[]

export const chatModelVariations = (id: ChatModelId) => {
  const model: ChatModel =
    chatModels.find((option) => option.id === id) ?? chatModels[0]
  return {
    context: model.context,
    defaultEffort: model.defaultEffort ?? DEFAULT_CHAT_EFFORT,
    efforts: model.efforts ?? CHAT_EFFORTS,
  }
}

export const MAX_COMPACT_AT = Math.floor(
  Math.max(...chatModels.map(({ context }) => context)) * COMPACT_SHARE
)

export const compactAt = Schema.toStandardSchemaV1(
  Schema.Int.check(
    Schema.isBetween({ maximum: MAX_COMPACT_AT, minimum: MIN_COMPACT_AT })
  )
)

export const resolveChatEffort = (id: ChatModelId, effort?: ChatEffort) => {
  const { defaultEffort, efforts } = chatModelVariations(id)
  return efforts.find((option) => option === effort) ?? defaultEffort
}

export type ChatModelId = (typeof chatModels)[number]['id']

export const DEFAULT_CHAT_MODEL: ChatModelId = chatModels[0].id

export const AUTO_CHAT_MODELS: ChatModelId[] = [
  'anthropic/claude-haiku-5.5',
  'anthropic/claude-sonnet-5.5',
  'anthropic/claude-opus-5.5',
]

/** WARN(sync): In the same order as `AUTO_CHAT_MODELS`; each must be an effort its model supports. */
export const AUTO_CHAT_EFFORTS: ChatEffort[] = ['low', 'medium', 'high']

/** WARN(contract): Auto's fallbacks on Tamery and OpenRouter, each a candidate of its own; a window under Claude's would shrink every Auto chat's history and compaction point. */
export const CHAT_FALLBACKS: ChatModelId[] = [
  'openai/gpt-6.2-sol',
  'google/gemini-4-argon',
]

export const FIM_MODEL = 'codestral-latest'

export const FIM_PRICED_ID = `mistral/${FIM_MODEL}`

/** WARN(contract): Dictation's one model on Tamery credits and Google and OpenRouter keys; OpenAI keys run `OPENAI_DICTATION_MODEL`, Anthropic's take no audio. */
export const DICTATION_MODEL = 'google/gemini-3.8-flash'

export const OPENAI_DICTATION_MODEL = 'gpt-transcribe'

export const MODEL_IDS = {
  fast: ['anthropic/claude-haiku-5.5', 'google/gemini-3.8-flash'],
  query: ['anthropic/claude-opus-5.5', 'x-ai/grok-4.7'],
  search: ['google/gemini-3.8-flash', 'anthropic/claude-haiku-5.5'],
  structured: ['anthropic/claude-sonnet-5.5', 'x-ai/grok-4.7'],
  summary: ['google/gemini-3.8-flash', 'anthropic/claude-sonnet-5.5'],
  transcribe: [DICTATION_MODEL, 'google/gemini-4-argon'],
} as const

export const openRouterModels = (provider: typeof openrouter) => {
  const model = (id: string) => provider(id, { usage: { include: true } })
  const retryable = ([id, fallback]: readonly [string, string]) =>
    createRetryableModel({ model: model(id), retries: [model(fallback)] })
  return {
    chat: (id: ChatModelId, fast: boolean) => model(fast ? `${id}:nitro` : id),
    // WARN(race): ai-retry keeps the running attempt on its instance, so every read builds a new one; a shared instance crosses concurrent calls.
    models: {
      get fast() {
        return retryable(MODEL_IDS.fast)
      },
      get query() {
        return retryable(MODEL_IDS.query)
      },
      get search() {
        return retryable(MODEL_IDS.search)
      },
      get structured() {
        return retryable(MODEL_IDS.structured)
      },
      get summary() {
        return retryable(MODEL_IDS.summary)
      },
      get transcribe() {
        return retryable(MODEL_IDS.transcribe)
      },
    },
  }
}

export const { chat: chatModel, models } = openRouterModels(openrouter)
