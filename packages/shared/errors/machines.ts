import { Schema } from 'effect'

import { withMessage } from './http'

export class ChallengeMismatch extends Schema.TaggedError<ChallengeMismatch>()(
  'ChallengeMismatch',
  withMessage("We couldn't authenticate you. Please try signing in again.")
) {
  static readonly status = 406
}
