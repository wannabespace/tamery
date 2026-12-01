import { openrouter } from '@openrouter/ai-sdk-provider'
import type { AiProviderKind } from '@tamery/shared/ai-provider'
import { AI_KEY_PROVIDERS } from '@tamery/shared/ai-provider'
import { createRetryableModel } from 'ai-retry/language-model'
import { Schema } from 'effect'
import { memoize } from 'memoza'

interface ChatModel {
  cheap?: true
  context: number
  defaultEffort?: ChatEffort
  efforts?: readonly ChatEffort[]
  id: string
  name: string
  provider: string
  tier: ChatModelTier
}

/** WARN(contract): Taken from what the maker calls the model: its top line is `flagship`, its mid line `balanced`, its small fast line `fast`. */
export type ChatModelTier = 'flagship' | 'balanced' | 'fast'

/** WARN(contract): Every id must be an OpenRouter id that takes tools and `reasoning`, `context` and `efforts` from its catalog; no `reasoning_effort` means one effort. */
export const chatModels = [
  {
    id: 'anthropic/claude-opus-5.5',
    context: 1_000_000,
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    tier: 'flagship',
  },
  {
    id: 'anthropic/claude-fable-5.2',
    context: 1_000_000,
    name: 'Claude Fable 5.2',
    provider: 'Anthropic',
    tier: 'flagship',
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    context: 1_000_000,
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    tier: 'balanced',
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    context: 1_000_000,
    name: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    tier: 'fast',
  },
  {
    id: 'openai/gpt-6.2-astra',
    context: 1_050_000,
    name: 'GPT-6.2 Astra',
    provider: 'OpenAI',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6.2-sol',
    context: 1_050_000,
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6.1-terra',
    context: 1_050_000,
    name: 'GPT-6.1 Terra',
    provider: 'OpenAI',
    tier: 'balanced',
  },
  {
    id: 'openai/gpt-6-luna',
    context: 1_050_000,
    name: 'GPT-6 Luna',
    provider: 'OpenAI',
    tier: 'fast',
  },
  {
    id: 'google/gemini-4-argon',
    context: 1_048_576,
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 4 Argon',
    provider: 'Google',
    tier: 'flagship',
  },
  {
    id: 'google/gemini-4-carbon',
    context: 1_048_576,
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 4 Carbon',
    provider: 'Google',
    tier: 'flagship',
  },
  {
    id: 'google/gemini-4-neon',
    context: 1_048_576,
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Gemini 4 Neon',
    provider: 'Google',
    tier: 'balanced',
  },
  {
    id: 'google/gemini-4-hydrogen',
    context: 1_048_576,
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Gemini 4 Hydrogen',
    provider: 'Google',
    tier: 'balanced',
  },
  {
    id: 'google/gemini-3.8-flash',
    context: 1_048_576,
    efforts: ['low', 'medium', 'high'],
    name: 'Gemini 3.8 Flash',
    provider: 'Google',
    tier: 'fast',
  },
  {
    id: 'x-ai/grok-4.7',
    context: 500_000,
    efforts: ['low', 'medium', 'high', 'xhigh'],
    name: 'Grok 4.7',
    provider: 'xAI',
    tier: 'flagship',
  },
  {
    id: '~deepseek/deepseek-pro-latest',
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'DeepSeek Pro',
    provider: 'DeepSeek',
    tier: 'flagship',
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'Kimi K3.1 Pro',
    provider: 'Moonshot',
    tier: 'flagship',
  },
  {
    id: 'qwen/qwen4-max',
    context: 1_000_000,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'xhigh'],
    name: 'Qwen4 Max',
    provider: 'Qwen',
    tier: 'flagship',
  },
  {
    id: 'z-ai/glm-5.3',
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'GLM 5.3',
    provider: 'Z.ai',
    tier: 'flagship',
  },
  {
    id: 'mistralai/mistral-large-4-0',
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['high'],
    name: 'Mistral Large 4',
    provider: 'Mistral',
    tier: 'flagship',
  },
  {
    id: 'z-ai/glm-5.3-flash',
    cheap: true,
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'GLM 5.3 Flash',
    provider: 'Z.ai',
    tier: 'fast',
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    cheap: true,
    context: 1_048_576,
    defaultEffort: 'high',
    efforts: ['low', 'high', 'max'],
    name: 'DeepSeek V4.1 Flash',
    provider: 'DeepSeek',
    tier: 'fast',
  },
  {
    id: 'particle-ai/particle-1',
    cheap: true,
    context: 1_048_576,
    efforts: ['low', 'medium', 'high'],
    name: 'Particle-1',
    provider: 'Particle',
    tier: 'fast',
  },
  {
    id: 'minimax/minimax-m3.1-flash',
    cheap: true,
    context: 1_048_576,
    efforts: ['medium'],
    name: 'MiniMax M3.1 Flash',
    provider: 'MiniMax',
    tier: 'fast',
  },
  {
    id: 'qwen/qwen3.8-flash',
    cheap: true,
    context: 1_000_000,
    efforts: ['medium'],
    name: 'Qwen3.8 Flash',
    provider: 'Qwen',
    tier: 'fast',
  },
] as const satisfies readonly ChatModel[]

export const CHAT_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

export type ChatEffort = (typeof CHAT_EFFORTS)[number]

export const chatEffort = Schema.toStandardSchemaV1(
  Schema.Literals(CHAT_EFFORTS)
)

export const DEFAULT_CHAT_EFFORT: ChatEffort = 'medium'

export const chatModelVariations = (id: ChatModelId) => {
  const model: ChatModel =
    chatModels.find((option) => option.id === id) ?? chatModels[0]
  return {
    context: model.context,
    defaultEffort: model.defaultEffort ?? DEFAULT_CHAT_EFFORT,
    efforts: model.efforts ?? CHAT_EFFORTS,
  }
}

const COMPACT_SHARE = 0.8

export const MIN_COMPACT_AT = 50_000

export const MAX_COMPACT_AT = Math.floor(
  Math.max(...chatModels.map(({ context }) => context)) * COMPACT_SHARE
)

export const ENDPOINT_CONTEXT = 128_000

export const compactAt = Schema.toStandardSchemaV1(
  Schema.Int.check(
    Schema.isBetween({ maximum: MAX_COMPACT_AT, minimum: MIN_COMPACT_AT })
  )
)

const COMPACT_AT_UNITS = { '': 1, k: 1000, m: 1_000_000 } as const

export const parseCompactAt = (text: string, context?: number) => {
  const match = /^(?<digits>\d+(?:\.\d+)?)(?<unit>[km%]?)$/u.exec(
    text.toLowerCase().replaceAll(/[\s,_]/gu, '')
  )
  if (!match?.groups) {
    return null
  }
  const { digits, unit } = match.groups
  const amount = Number(digits)
  if (unit === '%') {
    return context ? Math.round((context * amount) / 100) : null
  }
  const scale = COMPACT_AT_UNITS[unit as keyof typeof COMPACT_AT_UNITS]
  return Math.round(
    unit === '' && amount < 1000 ? amount * 1000 : amount * scale
  )
}

export const getCompactAt = (context: number, picked: number | null) => {
  const limit = Math.floor(context * COMPACT_SHARE)
  return Math.min(picked ?? limit, limit)
}

export const resolveCompactAt = (id: ChatModelId, picked: number | null) =>
  getCompactAt(chatModelVariations(id).context, picked)

export const resolveChatEffort = (id: ChatModelId, effort?: ChatEffort) => {
  const { defaultEffort, efforts } = chatModelVariations(id)
  return efforts.find((option) => option === effort) ?? defaultEffort
}

export type ChatModelId = (typeof chatModels)[number]['id']

export const DEFAULT_CHAT_MODEL: ChatModelId = chatModels[0].id

export const AUTO_MODEL = 'auto'

export const chatModelPick = Schema.toStandardSchemaV1(
  Schema.Literals([AUTO_MODEL, ...chatModels.map(({ id }) => id)])
)

export type ChatModelPick = typeof chatModelPick.Type

/** WARN(contract): One model id runs on every provider serving its maker (`AI_KEY_PROVIDERS`, an agent's `family`); OpenRouter and Tamery serve all, an endpoint only Auto. */
export const servesModel = (
  provider: { family?: string | null; kind: AiProviderKind },
  model: (typeof chatModels)[number]
) => {
  if (provider.kind === 'tamery' || provider.kind === 'openrouter') {
    return true
  }
  if (provider.kind === 'agent') {
    return provider.family === model.provider
  }
  return (
    provider.kind !== 'endpoint' &&
    AI_KEY_PROVIDERS[provider.kind] === model.provider
  )
}

export const servesPick = (
  provider: { family: string | null; kind: AiProviderKind },
  pick: ChatModelPick
) => {
  if (pick === AUTO_MODEL) {
    return true
  }
  const model = chatModels.find(({ id }) => id === pick)
  return !!model && servesModel(provider, model)
}

export const chatModelsFor = (
  providers: { family: string | null; kind: AiProviderKind }[]
) =>
  chatModels.filter((model) =>
    providers.some((provider) => servesModel(provider, model))
  )

export interface ChatRouting {
  auto: boolean
  fast: boolean
}

export const AUTO_CHAT_MODELS: ChatModelId[] = [
  'anthropic/claude-haiku-5.5',
  'anthropic/claude-sonnet-5.5',
  'anthropic/claude-opus-5.5',
]

/** WARN(sync): In the same order as `AUTO_CHAT_MODELS`; each must be an effort its model supports. */
export const AUTO_CHAT_EFFORTS: ChatEffort[] = ['low', 'medium', 'high']

const CHAT_FALLBACKS: ChatModelId[] = [
  'openai/gpt-6.2-sol',
  'x-ai/grok-4.7',
  'google/gemini-4-argon',
]

export const FIM_MODEL = 'codestral-latest'

export const FIM_PRICED_ID = `mistral/${FIM_MODEL}`

export const MODEL_IDS = {
  fast: ['anthropic/claude-haiku-5.5', 'google/gemini-3.8-flash'],
  query: ['anthropic/claude-opus-5.5', 'x-ai/grok-4.7'],
  search: ['google/gemini-3.8-flash', 'anthropic/claude-haiku-5.5'],
  structured: ['anthropic/claude-sonnet-5.5', 'x-ai/grok-4.7'],
  summary: ['google/gemini-3.8-flash', 'anthropic/claude-sonnet-5.5'],
  transcribe: ['google/gemini-3.8-flash', 'google/gemini-4-argon'],
} as const

export const openRouterModels = (provider: typeof openrouter) => {
  const model = (id: string) => provider(id, { usage: { include: true } })
  const retryable = ([id, fallback]: readonly [string, string]) =>
    createRetryableModel({ model: model(id), retries: [model(fallback)] })
  return {
    chat: (id: ChatModelId, { auto, fast }: ChatRouting) =>
      createRetryableModel({
        model: model(fast ? `${id}:nitro` : id),
        retries: auto
          ? CHAT_FALLBACKS.filter((fallback) => fallback !== id).map(
              (fallback) => model(fallback)
            )
          : [],
      }),
    models: {
      fast: retryable(MODEL_IDS.fast),
      query: retryable(MODEL_IDS.query),
      search: retryable(MODEL_IDS.search),
      structured: retryable(MODEL_IDS.structured),
      summary: retryable(MODEL_IDS.summary),
      transcribe: retryable(MODEL_IDS.transcribe),
    },
  }
}

const tamery = openRouterModels(openrouter)

export const chatModel = memoize(tamery.chat, {
  cacheKey: (id, { auto, fast }) => `${id}:${fast}:${auto}`,
})

export const { models } = tamery
