import { Schema } from 'effect'

export class LockTimedOut extends Schema.TaggedError<LockTimedOut>()(
  'LockTimedOut',
  { cause: Schema.Unknown }
) {}
