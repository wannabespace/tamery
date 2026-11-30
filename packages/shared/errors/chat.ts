import { error } from '@orpc/contract'

export class ChatNotFound extends error('NOT_FOUND', {
  message: 'Chat not found',
}) {
  static readonly status = 404
}

export class ModelUnavailable extends error('MODEL_UNAVAILABLE', {
  message:
    'None of your providers runs this model. Pick another model or Auto.',
}) {
  static readonly status = 422
}
