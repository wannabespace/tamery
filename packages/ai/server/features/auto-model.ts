import { Array as Arr, Effect, Number as Num, Schema } from 'effect'

import type { AppUIMessage } from '../../message'
import { isContinue, textFromMessage } from '../../message'
import type { ChatModelId } from '../../models/list'
import {
  AUTO_CHAT_EFFORTS,
  AUTO_CHAT_MODELS,
  CHAT_FALLBACKS,
  chatModels,
  DEFAULT_CHAT_MODEL,
  resolveChatEffort,
} from '../../models/list'
import type { ChatEffort } from '../../models/settings'
import {
  AUTO_MODEL,
  DEFAULT_CHAT_EFFORT,
  servesModel,
} from '../../models/settings'
import { logProviderError } from '../../provider-error'
import type { PricedUsage } from '../../usage/record'
import type { ChatProvider } from '../models/own-key'
import { OWN_KEY_AUTO_MODELS, ownApiKey } from '../models/own-key'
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
  onJevUsage: (usage: PricedUsage) => Effect.Effect<void>,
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
    Effect.map(({ score }) =>
      Num.clamp(Math.round(score), {
        maximum: AUTO_CHAT_MODELS.length - 1,
        minimum: 0,
      })
    ),
    Effect.tapError((failure) => logProviderError('jev difficulty', failure)),
    Effect.orElseSucceed(() => STANDARD_TIER)
  )
}

export interface ChatCandidate {
  effort: ChatEffort
  model: ChatModelId | null
  provider: ChatProvider
}

type OnJevUsage = (
  rater: ChatProvider
) => (usage: PricedUsage) => Effect.Effect<void>

const lastAnswerOn = (
  messages: AppUIMessage[],
  models: readonly ChatModelId[]
) =>
  messages.findLast(
    ({ metadata, role }) =>
      role === 'assistant' &&
      !!metadata?.model &&
      models.includes(metadata.model)
  )?.metadata

const unratedModel = (messages: AppUIMessage[]) => {
  const previous = lastAnswerOn(
    messages,
    chatModels.map(({ id }) => id)
  )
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
  const turn = data.messages.at(-1)
  if (turn?.role !== 'user' || isContinue(turn)) {
    return unratedModel(data.messages)
  }
  const previous = lastAnswerOn(data.messages, AUTO_CHAT_MODELS)?.model
  const floor = previous ? AUTO_CHAT_MODELS.indexOf(previous) : -1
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
}): Effect.gen.Return<readonly [ChatCandidate, ...ChatCandidate[]] | null> {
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
    return Arr.isArrayNonEmpty(candidates) ? candidates : null
  }
  // WARN(contract): Jev rates only for a leading Tamery or OpenRouter: rating for a fallback would send the request past a provider that may answer, and bill Tamery for it.
  const [lead] = data.providers
  const tier =
    lead?.kind === 'tamery' || lead?.kind === 'openrouter'
      ? yield* ratedModel(data, lead)
      : unratedModel(data.messages)
  const tiers = [
    tier,
    ...CHAT_FALLBACKS.filter((model) => model !== tier.model).map((model) => ({
      effort: resolveChatEffort(model, tier.effort),
      model,
    })),
  ]
  const candidates = data.providers.flatMap((provider): ChatCandidate[] => {
    if (provider.kind === 'endpoint') {
      return [{ effort: DEFAULT_CHAT_EFFORT, model: null, provider }]
    }
    if (provider.kind === 'tamery' || provider.kind === 'openrouter') {
      return tiers.map((pick) => ({ ...pick, provider }))
    }
    const model = OWN_KEY_AUTO_MODELS[provider.kind]
    return [{ effort: resolveChatEffort(model), model, provider }]
  })
  return Arr.isArrayNonEmpty(candidates) ? candidates : null
})
