import { Schema } from 'effect'

export class SignInCancelled extends Schema.TaggedError<SignInCancelled>()(
  'SignInCancelled',
  {}
) {}

export class SessionCheckFailed extends Schema.TaggedError<SessionCheckFailed>()(
  'SessionCheckFailed',
  { message: Schema.String }
) {}
