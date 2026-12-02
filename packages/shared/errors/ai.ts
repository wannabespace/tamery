import { Schema } from 'effect'

import { withMessage } from './http'

const REQUEST_FAILED_MESSAGES = {
  complete: 'The completion failed. Try again.',
  diagnose: 'Explain with AI failed. Try again.',
  filters: 'AI filters failed. Try again.',
  fix: 'Fix with AI failed. Try again.',
  update: 'Edit with AI failed. Try again.',
} as const

export class AiRequestFailed extends Schema.TaggedError<AiRequestFailed>()(
  'AiRequestFailed',
  { message: Schema.String }
) {
  static readonly status = 500

  static of(feature: keyof typeof REQUEST_FAILED_MESSAGES) {
    return new AiRequestFailed({ message: REQUEST_FAILED_MESSAGES[feature] })
  }
}

export class AiProviderUnreachable extends Schema.TaggedError<AiProviderUnreachable>()(
  'AiProviderUnreachable',
  withMessage('Could not reach the provider. Try again.')
) {
  static readonly status = 502
}

export class AiKeyRefused extends Schema.TaggedError<AiKeyRefused>()(
  'AiKeyRefused',
  withMessage('The provider refused this key. Check it and try again.')
) {
  static readonly status = 400
}

export class AiEndpointRejected extends Schema.TaggedError<AiEndpointRejected>()(
  'AiEndpointRejected',
  withMessage(
    'The endpoint did not accept this address or model. Check them and try again.'
  )
) {
  static readonly status = 422
}

export class PrivateAiEndpoint extends Schema.TaggedError<PrivateAiEndpoint>()(
  'PrivateAiEndpoint',
  { message: Schema.String }
) {
  static readonly status = 400
}

export class AiProvidersFull extends Schema.TaggedError<AiProvidersFull>()(
  'AiProvidersFull',
  withMessage('Your list holds as many providers as it can. Remove one first.')
) {
  static readonly status = 409
}

export class AiProvidersChanged extends Schema.TaggedError<AiProvidersChanged>()(
  'AiProvidersChanged',
  withMessage(
    'Your providers changed, or an agent is below another provider. Reload and try again.'
  )
) {
  static readonly status = 409
}
