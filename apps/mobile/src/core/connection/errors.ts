import { Schema } from 'effect'

export class ConnectionStringNotFound extends Schema.TaggedError<ConnectionStringNotFound>()(
  'ConnectionStringNotFound',
  { message: Schema.String }
) {}

export class InvalidConnectionString extends Schema.TaggedError<InvalidConnectionString>()(
  'InvalidConnectionString',
  { message: Schema.String }
) {}
