import { Schema } from 'effect'

import { withMessage } from './http'

export class ChatNotFound extends Schema.TaggedError<ChatNotFound>()(
  'ChatNotFound',
  withMessage('Chat not found')
) {
  static readonly status = 404
}

export class PinnedProviderUnavailable extends Schema.TaggedError<PinnedProviderUnavailable>()(
  'PinnedProviderUnavailable',
  withMessage(
    'This chat uses only one provider, and it can’t answer now. Use any provider, or turn it on in Settings → AI.'
  )
) {
  static readonly status = 422
}

export class ModelUnavailable extends Schema.TaggedError<ModelUnavailable>()(
  'ModelUnavailable',
  withMessage(
    'None of your providers runs this model. Pick another model or Auto.'
  )
) {
  static readonly status = 422
}

export class DictationNotSupported extends Schema.TaggedError<DictationNotSupported>()(
  'DictationNotSupported',
  withMessage(
    "Dictation needs a Google, OpenAI or OpenRouter key: Anthropic's models take no audio."
  )
) {
  static readonly status = 400
}

export class WebSearchNotSupported extends Schema.TaggedError<WebSearchNotSupported>()(
  'WebSearchNotSupported',
  withMessage(
    'Web search needs an AI key or Tamery credits: a custom endpoint cannot search.'
  )
) {
  static readonly status = 400
}
