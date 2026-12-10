import { Schema } from 'effect'

export class InvalidConnectionString extends Schema.TaggedError<InvalidConnectionString>()(
  'InvalidConnectionString',
  { message: Schema.String }
) {}
