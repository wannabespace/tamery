import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import type {
  AiKeyProvider,
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai/provider'
import type { LanguageModel, Tool, ToolSet, TranscriptionModel } from 'ai'
import { generateText, jsonSchema, tool } from 'ai'
import type { LanguageModel as ChatLanguageModel } from 'ai-retry'
import { Effect } from 'effect'

import type { ChatModelId } from '../../models/list'
import {
  chatModel,
  DICTATION_MODEL,
  models,
  OPENAI_DICTATION_MODEL,
  openRouterModels,
} from '../../models/list'
import { providerCall } from '../../provider-error'
import { publicFetch } from './public-fetch'

export type AiKey =
  | { key: string; provider: AiKeyProvider }
  | { baseUrl: string; key: string | null; model: string; provider: 'endpoint' }

export const TAMERY_ACCOUNT = 'tamery' as const
export type PayingKey = AiKey | typeof TAMERY_ACCOUNT

export interface ChatProvider {
  id: string
  key: PayingKey
  kind: Exclude<AiProviderKind, 'agent'>
  name: string
  status: AiProviderStatus | null
}

export const ownApiKey = (key: PayingKey) =>
  key === TAMERY_ACCOUNT ? undefined : (key.key ?? undefined)

type FixedModels = Record<'fast' | 'search' | 'summary', LanguageModel>

export type Dictation =
  | { kind: 'prompt'; model: LanguageModel }
  | { kind: 'transcription'; model: TranscriptionModel }

interface ProviderModels {
  chat: (id: ChatModelId, fast: boolean) => ChatLanguageModel
  dictation: Dictation | null
  models: FixedModels
  webSearch: Tool | null
}

const bareId = (id: string) => id.replace(/^~?[^/]+\//u, '')

const claudeModels = (apiKey: string): ProviderModels => {
  const anthropic = createAnthropic({ apiKey })
  return {
    chat: (id) => anthropic(bareId(id).replaceAll('.', '-')),
    dictation: null,
    models: {
      fast: anthropic('claude-haiku-5-5'),
      search: anthropic('claude-haiku-5-5'),
      summary: anthropic('claude-sonnet-5-5'),
    },
    webSearch: anthropic.tools.webSearch_20260318(),
  }
}

const googleModels = (apiKey: string): ProviderModels => {
  const google = createGoogleGenerativeAI({ apiKey })
  return {
    chat: (id) => google(bareId(id)),
    dictation: { kind: 'prompt', model: google(bareId(DICTATION_MODEL)) },
    models: {
      fast: google('gemini-3.8-flash'),
      search: google('gemini-3.8-flash'),
      summary: google('gemini-3.8-flash'),
    },
    webSearch: google.tools.googleSearch({}),
  }
}

const openaiModels = (apiKey: string): ProviderModels => {
  const openai = createOpenAI({ apiKey })
  return {
    chat: (id) => openai(bareId(id)),
    dictation: {
      kind: 'transcription',
      model: openai.transcription(OPENAI_DICTATION_MODEL),
    },
    models: {
      fast: openai('gpt-6.1-terra'),
      search: openai('gpt-6.1-terra'),
      summary: openai('gpt-6.1-terra'),
    },
    webSearch: openai.tools.webSearch(),
  }
}

const XAI_URL = 'https://api.x.ai/v1'

const xaiModels = (apiKey: string): ProviderModels => {
  const xai = createOpenAI({ apiKey, baseURL: XAI_URL, name: 'xai' })
  return {
    chat: (id) => xai(bareId(id)),
    dictation: null,
    models: {
      fast: xai('grok-4.7'),
      search: xai('grok-4.7'),
      summary: xai('grok-4.7'),
    },
    webSearch: xai.tools.webSearch(),
  }
}

const userOpenRouterModels = (apiKey: string): ProviderModels => {
  const openrouter = createOpenRouter({ apiKey })
  return {
    ...openRouterModels(openrouter),
    dictation: { kind: 'prompt', model: openrouter(DICTATION_MODEL) },
    webSearch: null,
  }
}

const endpointModels = ({
  baseUrl,
  key,
  model,
}: Extract<AiKey, { provider: 'endpoint' }>): ProviderModels => {
  const chat = createOpenAI({
    apiKey: key ?? '',
    baseURL: baseUrl,
    fetch: publicFetch,
    name: 'endpoint',
  }).chat(model)
  return {
    chat: () => chat,
    dictation: null,
    models: { fast: chat, search: chat, summary: chat },
    webSearch: null,
  }
}

const keyModels = {
  claude: claudeModels,
  google: googleModels,
  openai: openaiModels,
  openrouter: userOpenRouterModels,
  xai: xaiModels,
} satisfies Record<AiKeyProvider, (apiKey: string) => ProviderModels>

const providerModels = (key: AiKey) =>
  key.provider === 'endpoint'
    ? endpointModels(key)
    : keyModels[key.provider](key.key)

export const OWN_KEY_AUTO_MODELS = {
  claude: 'anthropic/claude-sonnet-5.5',
  google: 'google/gemini-4-argon',
  openai: 'openai/gpt-6.2-sol',
  xai: 'x-ai/grok-4.7',
} as const satisfies Record<Exclude<AiKeyProvider, 'openrouter'>, ChatModelId>

export const modelsFor = (key: PayingKey): FixedModels =>
  key === TAMERY_ACCOUNT ? models : providerModels(key).models

export const chatModelFor = (id: ChatModelId, fast: boolean, key: PayingKey) =>
  key === TAMERY_ACCOUNT
    ? chatModel(id, fast)
    : providerModels(key).chat(id, fast)

export const dictationFor = (key: PayingKey): Dictation | null =>
  key === TAMERY_ACCOUNT
    ? { kind: 'prompt', model: models.transcribe }
    : providerModels(key).dictation

export const ownKeyWebSearchTools = (key: PayingKey): ToolSet | undefined => {
  if (key === TAMERY_ACCOUNT) {
    return undefined
  }
  const { webSearch } = providerModels(key)
  return webSearch ? { web_search: webSearch } : undefined
}

/** WARN(contract): Sends a tool as the chat does, so an endpoint that refuses tools fails here rather than in every chat. */
export const verifyAiKey = (key: AiKey) =>
  providerCall(() =>
    generateText({
      maxOutputTokens: 16,
      model: modelsFor(key).fast,
      prompt: 'Reply with OK.',
      tools: {
        check: tool({
          description: 'Never call this tool.',
          inputSchema: jsonSchema({ properties: {}, type: 'object' }),
        }),
      },
    })
  ).pipe(Effect.asVoid)
