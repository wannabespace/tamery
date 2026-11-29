import { Schema } from 'effect'

export class ConnectionStringNotFound extends Schema.TaggedError<ConnectionStringNotFound>()(
  'ConnectionStringNotFound',
  { message: Schema.String }
) {}
