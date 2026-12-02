import { Effect, Schema } from 'effect'

import { SESSION_NOT_FOUND_MESSAGE } from '../constants'

export const withMessage = (message: string) => ({
  message: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed(message))
  ),
})

export class BadRequest extends Schema.TaggedError<BadRequest>()(
  'BadRequest',
  withMessage('Invalid request')
) {
  static readonly status = 400
}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  'Unauthorized',
  withMessage(SESSION_NOT_FOUND_MESSAGE)
) {
  static readonly status = 401
}

export class Forbidden extends Schema.TaggedError<Forbidden>()(
  'Forbidden',
  withMessage('You are not allowed to do this.')
) {
  static readonly status = 403
}

export class NotFound extends Schema.TaggedError<NotFound>()(
  'NotFound',
  withMessage('Not found')
) {
  static readonly status = 404
}

export class Conflict extends Schema.TaggedError<Conflict>()(
  'Conflict',
  withMessage('This conflicts with the current state.')
) {
  static readonly status = 409
}

export class TooManyRequests extends Schema.TaggedError<TooManyRequests>()(
  'TooManyRequests',
  {
    ...withMessage('Too many requests. Try again in a moment.'),
    reset: Schema.optionalKey(Schema.Number),
  }
) {
  static readonly status = 429
}

export class InternalError extends Schema.TaggedError<InternalError>()(
  'InternalError',
  withMessage('An unexpected error occurred')
) {
  static readonly status = 500
}

export const errorStatus = (error: unknown) =>
  (error as { constructor?: { status?: number } } | null)?.constructor
    ?.status ?? 500
