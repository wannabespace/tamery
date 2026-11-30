import { error } from '@orpc/contract'

export class SavedQueryNotFound extends error('NOT_FOUND', {
  message: 'Saved query not found',
}) {
  static readonly status = 404
}
