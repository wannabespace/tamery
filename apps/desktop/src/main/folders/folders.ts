import path from 'node:path'

import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { pickFile } from '../dialogs/pick-file'
import { FolderFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import { files } from './files'

/** WARN(security): A folder enters only through main's own dialog: a window names one by connection id and never hands main a path to it. */
const store = createPrivateStore<{ folders: Record<string, string> }>({
  defaults: { folders: {} },
  name: 'chat-folders',
})

const getFolder = (connectionId: string) => {
  const root = store.get('folders')[connectionId]
  return root ? { name: path.basename(root) || root, path: root } : null
}

const inFolder =
  <I, A>(work: (root: string, input: I) => Effect.Effect<A, FolderFailed>) =>
  (input: I & { connectionId: string }) => {
    const folder = getFolder(input.connectionId)
    return folder
      ? work(folder.path, input)
      : Effect.fail(
          new FolderFailed({
            message:
              'No folder is picked for this connection on this computer.',
          })
        )
  }

export const folders = {
  clear: (connectionId: string) =>
    store.set('folders', omit(store.get('folders'), [connectionId])),
  edit: inFolder(files.edit),
  get: getFolder,
  list: inFolder(files.list),
  pick: async (connectionId: string) => {
    const root = await pickFile({
      buttonLabel: 'Choose',
      defaultPath: getFolder(connectionId)?.path,
      properties: ['openDirectory', 'createDirectory'],
    })
    if (!root) {
      return null
    }
    store.set('folders', { ...store.get('folders'), [connectionId]: root })
    return getFolder(connectionId)
  },
  read: inFolder(files.read),
  search: inFolder(files.search),
}
