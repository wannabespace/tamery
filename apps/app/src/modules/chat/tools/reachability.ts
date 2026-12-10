import { isFileTool } from '@tamery/ai/file-tools'
import type { UnreachableReason } from '@tamery/chat/claims'
import { FOLDER_ELSEWHERE } from '@tamery/chat/claims'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

import { getFolder } from '../folder/folder'

export const getUnreachableReason = Effect.fn(function* getUnreachableReason({
  connectionResourceId,
  input,
  toolName,
}: Parameters<UnreachableReason>[0]) {
  if (isFileTool(toolName)) {
    const folder = yield* Effect.promise(() => getFolder(connectionResourceId))
    return folder ? null : FOLDER_ELSEWHERE
  }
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
