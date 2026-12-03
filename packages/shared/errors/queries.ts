import { Schema } from 'effect'

import { withMessage } from './http'

export class SavedQueryNotFound extends Schema.TaggedError<SavedQueryNotFound>()(
  'SavedQueryNotFound',
  withMessage('Saved query not found'),
  { httpApiStatus: 404 }
) {}
