import { FOLDER_ELSEWHERE } from '@tamery/chat/claims'
import type { LocalChange, LocalChangesHost } from '@tamery/chat/local-changes'
import { toError } from '@tamery/shared/utils'
import { queryOptions } from '@tanstack/react-query'
import { Effect } from 'effect'

import { bearerToken } from '~/core/auth/auth'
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

export const getFolder = (connectionResourceId: string) =>
  inFolder(connectionResourceId, (folders, connectionId) =>
    folders.get(connectionId)
  ).pipe(Effect.orElseSucceed(() => null))

const getChange = ({ input, toolName }: LocalChange) =>
  toolName === 'run_command'
    ? { command: input.command, toolName }
    : {
        newText: toolName === 'edit_file' ? input.newText : null,
        oldText: toolName === 'edit_file' ? input.oldText : null,
        path: input.path,
        toolName,
      }

export const localChangesHost: LocalChangesHost<never> = {
  judge: (change, { chatId, connectionResourceId }) =>
    inFolder(connectionResourceId, (folders, connectionId) =>
      folders.judge({
        change: getChange(change),
        chatId,
        connectionId,
        token: bearerToken.get() ?? null,
        toolCallId: change.toolCallId,
      })
    ),
  run: (change, { chatId, connectionResourceId }) =>
    inFolder<unknown>(connectionResourceId, (folders, connectionId) => {
      const input = { chatId, connectionId, toolCallId: change.toolCallId }
      if (change.toolName === 'run_command') {
        return folders.runCommand({ ...change.input, ...input })
      }
      return change.toolName === 'delete_file'
        ? folders.delete({ ...change.input, ...input })
        : folders.edit({ ...change.input, ...input })
    }),
  stop: ({ toolCallId }, { connectionResourceId }) =>
    inFolder(connectionResourceId, (folders) =>
      folders.stopCommand(toolCallId)
    ),
}
