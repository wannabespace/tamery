import { error } from '@orpc/contract'

export class ChatNotFound extends error('NOT_FOUND', {
  message: 'Chat not found',
}) {
  static readonly status = 404
}

export class PinnedProviderUnavailable extends error('MODEL_UNAVAILABLE', {
  message:
    'This chat uses only one provider, and it can’t answer now. Use any provider, or turn it on in Settings → AI.',
}) {
  static readonly status = 422
}

export class ModelUnavailable extends error('MODEL_UNAVAILABLE', {
  message:
    'None of your providers runs this model. Pick another model or Auto.',
}) {
  static readonly status = 422
}
