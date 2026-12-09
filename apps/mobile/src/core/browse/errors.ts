import { Schema } from 'effect'

export class RunFailed extends Schema.TaggedError<RunFailed>()('RunFailed', {
  hint: Schema.String,
  message: Schema.String,
  offline: Schema.Boolean,
  title: Schema.String,
}) {}
