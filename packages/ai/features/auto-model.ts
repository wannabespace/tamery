import { Array as Arr, Effect, Schema } from 'effect'

import type { AppUIMessage } from '../message'
import { textFromMessage } from '../message'
import type { ChatModelId } from '../models/list'
import {
  AUTO_CHAT_EFFORTS,
  AUTO_CHAT_MODELS,
  chatModels,
  DEFAULT_CHAT_MODEL,
  resolveChatEffort,
} from '../models/list'
import type { ChatProvider } from '../models/own-key'
import { OWN_KEY_AUTO_MODELS, ownApiKey } from '../models/own-key'
import type { ChatEffort } from '../models/settings'
import {
  AUTO_MODEL,
  DEFAULT_CHAT_EFFORT,
  servesModel,
} from '../models/settings'
import { logProviderError } from '../provider-error'
import type { JevUsage } from './jev'
import { askJev } from './jev'

// WARN(sync): One level per `AUTO_CHAT_MODELS` and `AUTO_CHAT_EFFORTS` entry, in the same order.
const DIFFICULTY = {
  criteria: [
    'A lookup or one simple query: count rows, show a table, find a record, explain a column',
    'A few queries with joins or aggregations, or a single row edit or schema change',
    'Open-ended analysis, a multi-step change or migration, debugging slow or failing SQL, or comparing databases',
  ],
  instructions:
    'How hard is `request` for an AI agent working in a database client?',
  type: 'score',
}

const decodeDifficultyAnswer = Schema.decodeUnknownEffect(
  Schema.Struct({ score: Schema.Number })
)

const REQUEST_LIMIT = 4000
const STANDARD_TIER = 1

const rate = (
  message: AppUIMessage,
  onJevUsage: (usage: JevUsage) => Effect.Effect<void>,
  apiKey?: string
) => {
  const request = textFromMessage(message).slice(0, REQUEST_LIMIT)
  if (!request) {
    return Effect.succeed(STANDARD_TIER)
  }
  return askJev({
    apiKey,
    onUsage: onJevUsage,
    questions: { difficulty: DIFFICULTY },
    state: { request },
  }).pipe(
    Effect.flatMap((answers) => decodeDifficultyAnswer(answers.difficulty)),
    Effect.map(({ score }) => Math.round(score)),
    Effect.tapError((failure) => logProviderError('jev difficulty', failure)),
    Effect.orElseSucceed(() => STANDARD_TIER)
  )
}

export interface ChatCandidate {
  effort: ChatEffort
  model: ChatModelId | null
  provider: ChatProvider
}

interface ChatPick {
  auto: boolean
  candidates: readonly [ChatCandidate, ...ChatCandidate[]]
}

type OnJevUsage = (
  rater: ChatProvider
) => (usage: JevUsage) => Effect.Effect<void>

const previousMetadata = (messages: AppUIMessage[]) =>
  messages.findLast((message) => message.role === 'assistant')?.metadata

const unratedModel = (messages: AppUIMessage[]) => {
  const previous = previousMetadata(messages)
  return {
    effort: previous?.effort ?? DEFAULT_CHAT_EFFORT,
    model:
      previous?.model ?? AUTO_CHAT_MODELS[STANDARD_TIER] ?? DEFAULT_CHAT_MODEL,
  }
}

const ratedModel = Effect.fn(function* ratedModel(
  data: { messages: AppUIMessage[]; onJevUsage: OnJevUsage },
  rater: ChatProvider
) {
  const previous = previousMetadata(data.messages)
  const turn = data.messages.at(-1)
  if (turn?.role !== 'user') {
    return unratedModel(data.messages)
  }
  const floor = previous?.model ? AUTO_CHAT_MODELS.indexOf(previous.model) : -1
  const level = yield* rate(turn, data.onJevUsage(rater), ownApiKey(rater.key))
  return {
    effort: AUTO_CHAT_EFFORTS[level] ?? DEFAULT_CHAT_EFFORT,
    model: AUTO_CHAT_MODELS[Math.max(floor, level)] ?? DEFAULT_CHAT_MODEL,
  }
})

/** WARN(engine): Never step down a model tier: a lighter model rereads the whole history without the prompt cache. */
export const pickChatModel = Effect.fn(function* pickChatModel(data: {
  effort?: ChatEffort
  messages: AppUIMessage[]
  model: string
  onJevUsage: OnJevUsage
  providers: readonly ChatProvider[]
}): Effect.gen.Return<ChatPick | null> {
  if (data.model !== AUTO_MODEL) {
    const picked = chatModels.find(({ series }) => series === data.model)
    if (!picked) {
      return null
    }
    const candidates = data.providers
      .filter((provider) => servesModel(provider, picked))
      .map((provider) => ({
        effort: resolveChatEffort(picked.id, data.effort),
        model: picked.id,
        provider,
      }))
    return Arr.isArrayNonEmpty(candidates) ? { auto: false, candidates } : null
  }
  // WARN(contract): Jev rates only for a leading Tamery or OpenRouter: rating for a fallback would send the request past a provider that may answer, and bill Tamery for it.
  const [lead] = data.providers
  const tier =
    lead?.kind === 'tamery' || lead?.kind === 'openrouter'
      ? yield* ratedModel(data, lead)
      : unratedModel(data.messages)
  const candidates = data.providers.map((provider): ChatCandidate => {
    if (provider.kind === 'endpoint') {
      return { effort: DEFAULT_CHAT_EFFORT, model: null, provider }
    }
    if (provider.kind === 'tamery' || provider.kind === 'openrouter') {
      return { ...tier, provider }
    }
    const model = OWN_KEY_AUTO_MODELS[provider.kind]
    return { effort: resolveChatEffort(model), model, provider }
  })
  return Arr.isArrayNonEmpty(candidates) ? { auto: true, candidates } : null
})
