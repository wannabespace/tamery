import { Effect, Schema, SchemaAST } from 'effect'

import { SESSION_NOT_FOUND_MESSAGE } from '../constants'

export const withMessage = (message: string) => ({
  message: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed(message))
  ),
})

export class BadRequest extends Schema.TaggedError<BadRequest>()(
  'BadRequest',
  withMessage('Invalid request'),
  { httpApiStatus: 400 }
) {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  'Unauthorized',
  withMessage(SESSION_NOT_FOUND_MESSAGE),
  { httpApiStatus: 401 }
) {}

export class Forbidden extends Schema.TaggedError<Forbidden>()(
  'Forbidden',
  withMessage('You are not allowed to do this.'),
  { httpApiStatus: 403 }
) {}

export class NotFound extends Schema.TaggedError<NotFound>()(
  'NotFound',
  withMessage('Not found'),
  { httpApiStatus: 404 }
) {}

export class Conflict extends Schema.TaggedError<Conflict>()(
  'Conflict',
  withMessage('This conflicts with the current state.'),
  { httpApiStatus: 409 }
) {}

export class TooManyRequests extends Schema.TaggedError<TooManyRequests>()(
  'TooManyRequests',
  {
    ...withMessage('Too many requests. Try again in a moment.'),
    reset: Schema.optionalKey(Schema.Number),
  },
  { httpApiStatus: 429 }
) {}

export class InternalError extends Schema.TaggedError<InternalError>()(
  'InternalError',
  withMessage('An unexpected error occurred'),
  { httpApiStatus: 500 }
) {}

const declaredSchemaStatus = (schema: Schema.Top) => {
  const status = SchemaAST.resolve(schema.ast)?.httpApiStatus
  return typeof status === 'number' ? status : null
}

export const schemaStatus = (schema: Schema.Top) =>
  declaredSchemaStatus(schema) ?? 500

export const declaredStatus = (error: unknown) => {
  const schema = (error as { constructor?: unknown } | null)?.constructor
  return Schema.isSchema(schema) ? declaredSchemaStatus(schema) : null
}

export const errorStatus = (error: unknown) => declaredStatus(error) ?? 500
