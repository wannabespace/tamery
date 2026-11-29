import { Effect, Schema } from 'effect'

import type { AppUIMessage } from '../message'
import { textFromMessage } from '../message'
import type { ChatEffort, ChatModelId, ChatModelPick } from '../models/list'
import {
  AUTO_CHAT_EFFORTS,
  AUTO_CHAT_MODELS,
  AUTO_MODEL,
  DEFAULT_CHAT_EFFORT,
  DEFAULT_CHAT_MODEL,
  resolveChatEffort,
} from '../models/list'
import type { AiKey, PayingKey } from '../models/own-key'
import {
  chatKeyFor,
  chatModelsFor,
  OWN_KEY_AUTO_MODELS,
  ownApiKey,
  TAMERY_ACCOUNT,
} from '../models/own-key'
import { logProviderError } from '../provider-error'
import type { JevUsage } from './jev'
import { askJev } from './jev'

// WARN: One level per `AUTO_CHAT_MODELS` and `AUTO_CHAT_EFFORTS` entry, in the same order.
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
    Effect.tapError((failure) =>
      Effect.sync(() => logProviderError('jev difficulty', failure))
    ),
    Effect.orElseSucceed(() => STANDARD_TIER)
  )
}

interface ChatPick {
  auto: boolean
  effort: ChatEffort
  key: PayingKey
  model: ChatModelId
}

/** WARN: Never step down a model tier: a lighter model rereads the whole history without the prompt cache. */
export const pickChatModel = Effect.fn(function* pickChatModel(data: {
  effort?: ChatEffort
  keys: AiKey[]
  messages: AppUIMessage[]
  model: ChatModelPick
  onJevUsage: (usage: JevUsage) => Effect.Effect<void>
}): Effect.gen.Return<ChatPick | null> {
  if (data.model !== AUTO_MODEL) {
    const picked = chatModelsFor(data.keys).find(
      (model) => model.id === data.model
    )
    return picked
      ? {
          auto: false,
          effort: resolveChatEffort(picked.id, data.effort),
          key: chatKeyFor(data.keys, picked) ?? TAMERY_ACCOUNT,
          model: picked.id,
        }
      : null
  }
  const [key = TAMERY_ACCOUNT] = data.keys
  if (key !== TAMERY_ACCOUNT && key.provider !== 'openrouter') {
    const model = OWN_KEY_AUTO_MODELS[key.provider]
    return { auto: true, effort: resolveChatEffort(model), key, model }
  }
  const previous = data.messages.findLast(
    (message) => message.role === 'assistant'
  )?.metadata
  const turn = data.messages.at(-1)
  if (turn?.role !== 'user') {
    return {
      auto: true,
      effort: previous?.effort ?? DEFAULT_CHAT_EFFORT,
      key,
      model:
        previous?.model ??
        AUTO_CHAT_MODELS[STANDARD_TIER] ??
        DEFAULT_CHAT_MODEL,
    }
  }
  const floor = previous?.model ? AUTO_CHAT_MODELS.indexOf(previous.model) : -1
  const level = yield* rate(turn, data.onJevUsage, ownApiKey(key))
  return {
    auto: true,
    effort: AUTO_CHAT_EFFORTS[level] ?? DEFAULT_CHAT_EFFORT,
    key,
    model: AUTO_CHAT_MODELS[Math.max(floor, level)] ?? DEFAULT_CHAT_MODEL,
  }
})
