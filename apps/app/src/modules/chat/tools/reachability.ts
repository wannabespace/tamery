import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

export const getUnreachableReason = Effect.fn(function* getUnreachableReason(
  input: unknown
) {
  if (
    !input ||
    typeof input !== 'object' ||
    !('connectionId' in input) ||
    typeof input.connectionId !== 'string'
  ) {
    return null
  }
  const connection = getCollections().connectionsCollection.get(
    input.connectionId
  )
  if (!connection) {
    return null
  }
  const { getFetchingConfig } = yield* Effect.promise(
    () => import('~/core/connection/fetching')
  )
  const { canSend, reason } = getFetchingConfig(connection)
  return canSend ? null : (reason ?? null)
})
