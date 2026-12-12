import { objectEntries } from '../utils'
import { REMOTE_TEXT_TOO_LONG_ERROR } from './remote-agent'

export const AI_KEY_PROVIDERS = {
  claude: 'Claude',
  google: 'Google',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  xai: 'xAI',
} as const

export type AiKeyProvider = keyof typeof AI_KEY_PROVIDERS

export const isAiKeyProvider = (kind: string): kind is AiKeyProvider =>
  kind in AI_KEY_PROVIDERS

export type AiProviderKind = AiKeyProvider | 'agent' | 'endpoint' | 'tamery'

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

export const AGENT_BUSY_ERROR =
  'This chat is already answering in another window.'

// WARN(sync): Names `MAX_TURNS` in apps/desktop/src/main/agents/agent-host.ts.
export const AGENT_HOST_FULL_ERROR =
  'That computer is already answering 3 chats from your other devices. Send this again when one of them ends.'

const REFUSALS = new Set([
  AGENT_BUSY_ERROR,
  AGENT_HOST_FULL_ERROR,
  REMOTE_TEXT_TOO_LONG_ERROR,
])

export const isTurnRefused = (error: unknown) =>
  error instanceof Error && REFUSALS.has(error.message)

export const TAMERY_CREDITS = 'Tamery credits'

export const CUSTOM_ENDPOINT = 'Custom endpoint'

export const MAX_AI_PROVIDERS = 100

/** WARN(contract): The model maker of a known ACP adapter, by its exact program or package name; an unknown agent serves Auto only. */
const AGENT_FAMILIES = {
  Claude: ['claude-agent-acp', 'claude-code-acp'],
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
    family: 'Claude',
    id: 'claude-code',
    name: 'Claude Code',
    program: 'claude',
  },
  {
    command: 'npx @agentclientprotocol/codex-acp@2.12.1',
    family: 'OpenAI',
    id: 'codex',
    name: 'Codex',
    program: 'codex',
  },
  {
    command: 'npx @google/gemini-cli@0.71.1 --acp',
    family: 'Google',
    id: 'gemini-cli',
    name: 'Gemini CLI',
    program: 'gemini',
  },
  {
    command: 'npx @xai-official/grok@1.0.98 agent stdio',
    family: 'xAI',
    id: 'grok-build',
    name: 'Grok Build',
    program: 'grok',
  },
] satisfies {
  command: string
  family: AgentFamily
  id: string
  name: string
  program: string
}[]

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
