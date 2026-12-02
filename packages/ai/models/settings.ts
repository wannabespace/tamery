import type { AiProviderKind } from '@tamery/shared/ai-provider'
import { AI_KEY_PROVIDERS } from '@tamery/shared/ai-provider'
import { Schema } from 'effect'

/** WARN(contract): Taken from what the maker calls the model: its top line is `flagship`, its mid line `balanced`, its small fast line `fast`. */
export type ChatModelTier = 'flagship' | 'balanced' | 'fast'

export const CHAT_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

export type ChatEffort = (typeof CHAT_EFFORTS)[number]

export const chatEffort = Schema.toStandardSchemaV1(
  Schema.Literals(CHAT_EFFORTS)
)

export const DEFAULT_CHAT_EFFORT: ChatEffort = 'medium'

export const AUTO_MODEL = 'auto'

export const COMPACT_SHARE = 0.8

export const MIN_COMPACT_AT = 50_000

export const ENDPOINT_CONTEXT = 128_000

export const getCompactAt = (context: number, picked: number | null) => {
  const limit = Math.floor(context * COMPACT_SHARE)
  return Math.min(picked ?? limit, limit)
}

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

/** WARN(contract): One model id runs on every provider serving its maker (`AI_KEY_PROVIDERS`, an agent's `family`); OpenRouter and Tamery serve all, an endpoint only Auto. */
export const servesModel = (
  provider: { family?: string | null; kind: AiProviderKind },
  model: { provider: string }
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
