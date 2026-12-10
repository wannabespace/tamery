import { FOLDER_ELSEWHERE } from '@tamery/chat/claims'
import { toError } from '@tamery/shared/utils'
import { queryOptions } from '@tanstack/react-query'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'

type Folders = NonNullable<typeof window.electron>['folders']

export const folderQuery = (connectionId: string) =>
  queryOptions({
    placeholderData: undefined,
    queryFn: async () =>
      (await window.electron?.folders.get(connectionId)) ?? null,
    queryKey: ['chat-folder', connectionId],
    staleTime: 0,
    throwOnError: false,
  })

const open = (connectionResourceId: string) => {
  const connectionId =
    getCollections().connectionsResourcesCollection.get(connectionResourceId)
      ?.connectionId ?? null
  const folders = window.electron?.folders ?? null
  return folders && connectionId ? { connectionId, folders } : null
}

export const getFolder = async (connectionResourceId: string) => {
  const opened = open(connectionResourceId)
  return opened ? await opened.folders.get(opened.connectionId) : null
}

export const inFolder = <A>(
  connectionResourceId: string,
  work: (folders: Folders, connectionId: string) => Promise<A>
) =>
  Effect.tryPromise({
    catch: toError,
    try: () => {
      const opened = open(connectionResourceId)
      return opened
        ? work(opened.folders, opened.connectionId)
        : Promise.reject(new Error(FOLDER_ELSEWHERE))
    },
  })
