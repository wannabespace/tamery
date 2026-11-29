import { MODEL_UNAVAILABLE_MESSAGE } from '@tamery/ai/models'
import { Schema } from 'effect'

import type { ORPCErrorTable } from '~/platform/orpc-error'

export class ChatNotFound extends Schema.TaggedError<ChatNotFound>()(
  'ChatNotFound',
  {}
) {}

export class ConnectionResourceNotFound extends Schema.TaggedError<ConnectionResourceNotFound>()(
  'ConnectionResourceNotFound',
  {}
) {}

export class ModelUnavailable extends Schema.TaggedError<ModelUnavailable>()(
  'ModelUnavailable',
  {}
) {}

export const chatErrors = {
  ChatNotFound: () => ({ code: 'NOT_FOUND', message: 'Chat not found' }),
  ConnectionResourceNotFound: () => ({
    code: 'NOT_FOUND',
    message: 'Connection resource not found',
  }),
  ModelUnavailable: () => ({
    code: 'MODEL_UNAVAILABLE',
    message: MODEL_UNAVAILABLE_MESSAGE,
  }),
} satisfies ORPCErrorTable
