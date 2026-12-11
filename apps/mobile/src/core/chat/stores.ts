import { AUTO_MODEL, CHAT_EFFORTS } from '@tamery/ai/models/settings'
import { CHAT_MODEL_SORTS } from '@tamery/chat/model-sort'
import { Schema } from 'effect'

import { persistedStore } from '../storage/persisted-store'

export const chatModel = persistedStore('chat-model', Schema.String, AUTO_MODEL)

export const approvalMode = persistedStore(
  'chat-approval-mode',
  Schema.Literals(['ask', 'auto']),
  'ask'
)

export const chatModelSort = persistedStore(
  'chat-model-sort',
  Schema.Literals(CHAT_MODEL_SORTS),
  CHAT_MODEL_SORTS[0]
)

export const ModelOptions = Schema.Struct({
  effort: Schema.optional(Schema.Literals(CHAT_EFFORTS)),
  fast: Schema.optional(Schema.Boolean),
})

export type ChatModelOptions = typeof ModelOptions.Type

export const chatModelOptions = persistedStore(
  'chat-model-options',
  Schema.Record(Schema.String, ModelOptions),
  {}
)

export const chatTarget = persistedStore(
  'chat-target',
  Schema.NullOr(Schema.String),
  null
)

export const modelPick = (model = chatModel.get()) => ({
  ...chatModelOptions.get()[model],
  model,
})
