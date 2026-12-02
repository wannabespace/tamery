import { Schema } from 'effect'

import { withMessage } from './http'

export class SavedQueryNotFound extends Schema.TaggedError<SavedQueryNotFound>()(
  'SavedQueryNotFound',
  withMessage('Saved query not found')
) {
  static readonly status = 404
}
