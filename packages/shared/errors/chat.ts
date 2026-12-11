import { Schema } from 'effect'

import { withMessage } from './http'

export class ChatNotFound extends Schema.TaggedError<ChatNotFound>()(
  'ChatNotFound',
  withMessage('Chat not found'),
  { httpApiStatus: 404 }
) {}

export class PinnedProviderUnavailable extends Schema.TaggedError<PinnedProviderUnavailable>()(
  'PinnedProviderUnavailable',
  withMessage(
    'This chat uses only one provider, and it can’t answer now. Use any provider, or turn it on in Settings → AI.'
  ),
  { httpApiStatus: 422 }
) {}

export class AgentLimitReached extends Schema.TaggedError<AgentLimitReached>()(
  'AgentLimitReached',
  withMessage(
    'Your agent hit its plan limit. Wait for it to reset, or pick another provider for this chat.'
  ),
  { httpApiStatus: 429 }
) {}

export class ModelUnavailable extends Schema.TaggedError<ModelUnavailable>()(
  'ModelUnavailable',
  withMessage(
    'None of your providers runs this model. Pick another model or Auto.'
  ),
  { httpApiStatus: 422 }
) {}

export class DictationNotSupported extends Schema.TaggedError<DictationNotSupported>()(
  'DictationNotSupported',
  withMessage(
    "Dictation needs a Google, OpenAI or OpenRouter key: Anthropic's models take no audio."
  ),
  { httpApiStatus: 400 }
) {}

export class WebSearchNotSupported extends Schema.TaggedError<WebSearchNotSupported>()(
  'WebSearchNotSupported',
  withMessage(
    'Web search needs an AI key or Tamery credits: a custom endpoint cannot search.'
  ),
  { httpApiStatus: 400 }
) {}
