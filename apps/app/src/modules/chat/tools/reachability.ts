import { getCollections } from '~/core/collections'

export const getUnreachableReason = async (input: unknown) => {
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
  const { getFetchingConfig } = await import('~/core/connection/fetching')
  const { canSend, reason } = getFetchingConfig(connection)
  return canSend || !reason ? null : { connectionId: connection.id, reason }
}
