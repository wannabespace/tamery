import path from 'node:path'

import { omit } from '@tamery/shared/utils'
import { Effect } from 'effect'
import type { IpcMainInvokeEvent } from 'electron'
import { BrowserWindow, dialog } from 'electron'

import { pickFile } from '../dialogs/pick-file'
import { FolderFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import { capture } from '../windows/capture'
import type { Allow } from './files'
import { files } from './files'

/** WARN(security): A folder enters only through main's own dialog: a window names one by connection id and never hands main a path to it. */
const store = createPrivateStore<{
  allowed: string[]
  folders: Record<string, string>
}>({
  defaults: { allowed: [], folders: {} },
  name: 'chat-folders',
})

const DECISIONS = ['never', 'once', 'chat', 'always'] as const

const chatAllowed = new Map<string, string[]>()
const asking = new Map<string, Promise<(typeof DECISIONS)[number]>>()

const isWithin = (folder: string, file: string) => {
  const relative = path.relative(folder, file)
  return (
    !path.isAbsolute(relative) &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`)
  )
}

const ask = async (folder: string, event?: IpcMainInvokeEvent) => {
  const options = {
    buttons: [
      "Don't Allow",
      'Allow Once',
      'Allow in This Chat',
      'Always Allow',
    ],
    cancelId: 0,
    defaultId: 0,
    detail: `${folder}\n\nThe AI chat can then read this folder and its subfolders. A change to a file still waits for Run unless Auto mode runs it.`,
    message: 'Let the AI chat use files outside your folder?',
    type: 'question' as const,
  }
  const parent =
    (event && BrowserWindow.fromWebContents(event.sender)) ??
    BrowserWindow.getFocusedWindow()
  const { response } = await (parent
    ? dialog.showMessageBox(parent, options)
    : dialog.showMessageBox(options))
  const decision = DECISIONS[response] ?? 'never'
  capture.now({
    event: 'ai_chat_folder_outside_decided',
    properties: { decision },
  })
  return decision
}

/** WARN(security): Only the user's answer in main's own dialog lets a chat past its folder; the window only names the chat. */
const allowFor =
  (chatId: string, event?: IpcMainInvokeEvent): Allow =>
  (folder) =>
    Effect.promise(async () => {
      const granted = [
        ...store.get('allowed'),
        ...(chatAllowed.get(chatId) ?? []),
      ]
      if (granted.some((allowed) => isWithin(allowed, folder))) {
        return true
      }
      const key = `${chatId}\0${folder}`
      const pending =
        asking.get(key) ?? ask(folder, event).finally(() => asking.delete(key))
      asking.set(key, pending)
      const decision = await pending
      if (decision === 'chat') {
        chatAllowed.set(chatId, [...(chatAllowed.get(chatId) ?? []), folder])
      }
      if (decision === 'always' && !store.get('allowed').includes(folder)) {
        store.set('allowed', [...store.get('allowed'), folder])
      }
      return decision !== 'never'
    })

const getFolder = (connectionId: string) => {
  const root = store.get('folders')[connectionId]
  return root
    ? {
        allowed: store.get('allowed'),
        name: path.basename(root) || root,
        path: root,
      }
    : null
}

const inFolder =
  <I, A>(
    work: (
      root: string,
      input: I,
      allow: Allow
    ) => Effect.Effect<A, FolderFailed>
  ) =>
  (
    input: I & { chatId: string; connectionId: string },
    event?: IpcMainInvokeEvent
  ) => {
    const folder = getFolder(input.connectionId)
    return folder
      ? work(folder.path, input, allowFor(input.chatId, event))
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
  delete: inFolder(files.delete),
  edit: inFolder(files.edit),
  forget: () => {
    store.set('allowed', [])
    chatAllowed.clear()
  },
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
