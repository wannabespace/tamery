import { objectEntries } from './utils'

export const AI_KEY_PROVIDERS = {
  anthropic: 'Anthropic',
  google: 'Google',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
} as const

export type AiKeyProvider = keyof typeof AI_KEY_PROVIDERS

export const isAiKeyProvider = (kind: string): kind is AiKeyProvider =>
  kind in AI_KEY_PROVIDERS

// WARN(contract): The first model is the default.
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

// WARN(engine): Matched by message in the window: IPC errors arrive as bare messages.
export const AGENT_SIGNED_OUT_ERROR =
  'This agent isn’t signed in. Sign in once with its own tool in a terminal, then send the message again.'

export const isAgentSignedOut = (error: unknown) =>
  error instanceof Error && error.message === AGENT_SIGNED_OUT_ERROR

export const TAMERY_CREDITS = 'Tamery credits'

export const CUSTOM_ENDPOINT = 'Custom endpoint'

export const MAX_AI_PROVIDERS = 100

/** WARN(contract): The model maker of a known ACP adapter, by its exact program or package name; an unknown agent serves Auto only. */
const AGENT_FAMILIES = {
  Anthropic: ['claude-agent-acp', 'claude-code-acp'],
  Google: ['gemini', 'gemini-cli'],
  OpenAI: ['codex-acp'],
  xAI: ['grok'],
} as const

export type AgentFamily = keyof typeof AGENT_FAMILIES

const LAUNCHERS = new Set([
  'bun',
  'bunx',
  'dlx',
  'exec',
  'npm',
  'npx',
  'pnpm',
  'pnpx',
  'uvx',
  'x',
  'yarn',
])

/** WARN(security): Pinned npx packages from the ACP registry (cdn.agentclientprotocol.com/registry/v1/latest/registry.json); bump by hand, docs table too. */
export const AGENT_PRESETS = [
  {
    command: 'npx @agentclientprotocol/claude-agent-acp@0.113.0',
    family: 'Anthropic',
    id: 'claude-code',
    name: 'Claude Code',
  },
  {
    command: 'npx @agentclientprotocol/codex-acp@2.12.1',
    family: 'OpenAI',
    id: 'codex',
    name: 'Codex',
  },
  {
    command: 'npx @google/gemini-cli@0.71.1 --acp',
    family: 'Google',
    id: 'gemini-cli',
    name: 'Gemini CLI',
  },
  {
    command: 'npx @xai-official/grok@1.0.98 agent stdio',
    family: 'xAI',
    id: 'grok-build',
    name: 'Grok Build',
  },
] satisfies { command: string; family: AgentFamily; id: string; name: string }[]

export type AgentPreset = (typeof AGENT_PRESETS)[number]

export const AGENT_FAMILY_NAMES = objectEntries(AGENT_FAMILIES).map(
  ([family]) => family
)

const PACKAGE_VERSION = /(?<=.)@[^/]*$/u
const PATH_SEPARATOR = /[\\/]/u
const WINDOWS_EXTENSION = /\.(?:cmd|exe)$/u

const programName = (word: string) =>
  (word.replace(PACKAGE_VERSION, '').split(PATH_SEPARATOR).at(-1) ?? '')
    .toLowerCase()
    .replace(WINDOWS_EXTENSION, '')

export const getAgentFamily = (command: string[]): AgentFamily | null => {
  const program = command
    .filter((word) => !word.startsWith('-'))
    .map(programName)
    .find((name) => !LAUNCHERS.has(name))
  return (
    objectEntries(AGENT_FAMILIES).find(([, names]) =>
      names.some((name) => name === program)
    )?.[0] ?? null
  )
}
