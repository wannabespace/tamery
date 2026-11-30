export const AI_KEY_PROVIDERS = {
  anthropic: 'Anthropic',
  google: 'Google',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
} as const

export type AiKeyProvider = keyof typeof AI_KEY_PROVIDERS

export const isAiKeyProvider = (kind: string): kind is AiKeyProvider =>
  kind in AI_KEY_PROVIDERS

// WARN: The first model is the default.
const DICTATION_MODELS: Record<AiKeyProvider, { id: string; name: string }[]> =
  {
    anthropic: [],
    google: [
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
      { id: 'gemini-4-argon', name: 'Gemini 4 Argon' },
    ],
    openai: [
      { id: 'gpt-4o-transcribe', name: 'GPT-4o Transcribe' },
      { id: 'gpt-4o-mini-transcribe', name: 'GPT-4o mini Transcribe' },
      { id: 'whisper-1', name: 'Whisper' },
    ],
    openrouter: [
      { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
      { id: 'google/gemini-4-argon', name: 'Gemini 4 Argon' },
    ],
  }

export const getDictationModels = (providers: AiKeyProvider[]) =>
  providers.flatMap((provider) =>
    DICTATION_MODELS[provider].map((model) => ({ ...model, provider }))
  )

export const getDictationModel = (
  providers: AiKeyProvider[],
  picked: string | null
) => {
  const offered = getDictationModels(providers)
  return offered.find(({ id }) => id === picked) ?? offered[0] ?? null
}

export const AI_PROVIDER_KINDS = [
  'anthropic',
  'google',
  'openai',
  'openrouter',
  'endpoint',
  'agent',
  'tamery',
] as const satisfies readonly (
  | AiKeyProvider
  | 'agent'
  | 'endpoint'
  | 'tamery'
)[]

export type AiProviderKind = (typeof AI_PROVIDER_KINDS)[number]

export const AI_PROVIDER_STATUSES = [
  'invalid',
  'limited',
  'unavailable',
] as const

export type AiProviderStatus = (typeof AI_PROVIDER_STATUSES)[number]

export const TAMERY_CREDITS = 'Tamery credits'

export const CUSTOM_ENDPOINT = 'Custom endpoint'

/** WARN: The model maker a known ACP adapter runs, matched in its command; an unknown agent serves Auto only. Sync with `docs/account/ai-providers.mdx`. */
const AGENT_FAMILIES = [
  { command: 'claude', family: 'Anthropic' },
  { command: 'gemini', family: 'Google' },
  { command: 'codex', family: 'OpenAI' },
] as const

export type AgentFamily = (typeof AGENT_FAMILIES)[number]['family']

export const getAgentFamily = (command: string[]): AgentFamily | null =>
  AGENT_FAMILIES.find(({ command: name }) =>
    command.some((part) => part.toLowerCase().includes(name))
  )?.family ?? null
