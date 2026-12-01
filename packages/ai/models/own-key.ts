import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import type {
  AiKeyProvider,
  AiProviderKind,
  AiProviderStatus,
} from '@tamery/shared/ai-provider'
import { getDictationModel } from '@tamery/shared/ai-provider'
import type { LanguageModel, Tool, ToolSet, TranscriptionModel } from 'ai'
import {
  defaultSettingsMiddleware,
  generateText,
  jsonSchema,
  tool,
  wrapLanguageModel,
} from 'ai'
import type { createRetryableModel } from 'ai-retry/language-model'
import { Effect } from 'effect'

import { providerCall } from '../provider-error'
import type { ChatModelId, ChatRouting } from './list'
import { chatModel, models, openRouterModels } from './list'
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

type ChatLanguageModel = Exclude<
  Parameters<typeof createRetryableModel>[0]['model'],
  string
>

interface ProviderModels {
  chat: (id: ChatModelId, routing: ChatRouting) => ChatLanguageModel
  dictation: ((id: string) => Dictation) | null
  models: FixedModels
  webSearch:
    | { kind: 'none' }
    | { kind: 'openrouter-server-tool' }
    | { kind: 'tool'; tool: Tool }
}

const bareId = (id: string) => id.replace(/^~?[^/]+\//u, '')

const anthropicModels = (apiKey: string): ProviderModels => {
  const anthropic = createAnthropic({ apiKey })
  return {
    chat: (id) => anthropic(bareId(id).replaceAll('.', '-')),
    dictation: null,
    models: {
      fast: anthropic('claude-haiku-5-5'),
      search: anthropic('claude-haiku-5-5'),
      summary: anthropic('claude-sonnet-5-5'),
    },
    webSearch: { kind: 'tool', tool: anthropic.tools.webSearch_20260318() },
  }
}

const googleModels = (apiKey: string): ProviderModels => {
  const google = createGoogleGenerativeAI({ apiKey })
  return {
    chat: (id) => google(bareId(id)),
    dictation: (id) => ({ kind: 'prompt', model: google(id) }),
    models: {
      fast: google('gemini-3.8-flash'),
      search: google('gemini-3.8-flash'),
      summary: google('gemini-3.8-flash'),
    },
    webSearch: { kind: 'tool', tool: google.tools.googleSearch({}) },
  }
}

const openaiModels = (apiKey: string): ProviderModels => {
  const openai = createOpenAI({ apiKey })
  return {
    chat: (id) => {
      // WARN(contract): A `-pro` id runs its base model in pro reasoning mode; a real OpenAI id ending in `-pro` in `chatModels` would silently run as its base.
      const model = openai(bareId(id).replace(/-pro$/u, ''))
      return id.endsWith('-pro')
        ? wrapLanguageModel({
            middleware: defaultSettingsMiddleware({
              settings: {
                providerOptions: { openai: { reasoningMode: 'pro' } },
              },
            }),
            model,
          })
        : model
    },
    dictation: (id) => ({
      kind: 'transcription',
      model: openai.transcription(id),
    }),
    models: {
      fast: openai('gpt-6.1-terra'),
      search: openai('gpt-6.1-terra'),
      summary: openai('gpt-6.1-terra'),
    },
    webSearch: { kind: 'tool', tool: openai.tools.webSearch() },
  }
}

const userOpenRouterModels = (apiKey: string): ProviderModels => {
  const openrouter = createOpenRouter({ apiKey })
  return {
    ...openRouterModels(openrouter),
    dictation: (id) => ({ kind: 'prompt', model: openrouter(id) }),
    webSearch: { kind: 'openrouter-server-tool' },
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
    webSearch: { kind: 'none' },
  }
}

const keyModels = {
  anthropic: anthropicModels,
  google: googleModels,
  openai: openaiModels,
  openrouter: userOpenRouterModels,
} satisfies Record<AiKeyProvider, (apiKey: string) => ProviderModels>

const providerModels = (key: AiKey) =>
  key.provider === 'endpoint'
    ? endpointModels(key)
    : keyModels[key.provider](key.key)

export const OWN_KEY_AUTO_MODELS = {
  anthropic: 'anthropic/claude-sonnet-5.5',
  google: 'google/gemini-4-argon',
  openai: 'openai/gpt-6.2-sol',
} as const satisfies Record<Exclude<AiKeyProvider, 'openrouter'>, ChatModelId>

export const modelsFor = (key: PayingKey): FixedModels =>
  key === TAMERY_ACCOUNT ? models : providerModels(key).models

export const chatModelFor = (
  id: ChatModelId,
  routing: ChatRouting,
  key: PayingKey
) =>
  key === TAMERY_ACCOUNT
    ? chatModel(id, routing)
    : providerModels(key).chat(id, routing)

export const dictationFor = (
  keys: Extract<AiKey, { provider: AiKeyProvider }>[],
  picked: string | null
): Dictation | null => {
  if (keys.length === 0) {
    return { kind: 'prompt', model: models.transcribe }
  }
  const model = getDictationModel(
    keys.map(({ provider }) => provider),
    picked
  )
  const key = keys.find(({ provider }) => provider === model?.provider)
  return (model && key && providerModels(key).dictation?.(model.id)) ?? null
}

export const ownKeyWebSearchTools = (key: PayingKey): ToolSet | undefined => {
  if (key === TAMERY_ACCOUNT) {
    return undefined
  }
  const { webSearch } = providerModels(key)
  return webSearch.kind === 'tool' ? { web_search: webSearch.tool } : undefined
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
