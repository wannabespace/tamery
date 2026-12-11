import { homedir } from 'node:os'
import path from 'node:path'

import { omit } from '@tamery/shared/utils'
import { Effect, Semaphore } from 'effect'
import type { IpcMainInvokeEvent, MessageBoxOptions } from 'electron'
import { app, BrowserWindow, dialog, shell } from 'electron'

import { pickFile } from '../dialogs/pick-file'
import { FolderFailed } from '../errors'
import { createPrivateStore } from '../keys/private-store'
import { capture } from '../windows/capture'
import type { Access, Allow, Folder } from './files'
import { files } from './files'
import type { FileChange } from './judge'
import { judgeChange } from './judge'

/** WARN(security): A folder enters only through main's own dialog: a window names one by connection id and never hands main a path to it. */
const store = createPrivateStore<{
  allowed: string[]
  folders: Record<string, Folder>
}>({
  defaults: { allowed: [], folders: {} },
  name: 'chat-folders',
})

const DECISIONS = ['never', 'once', 'chat', 'always'] as const

const chatAllowed = new Map<string, string[]>()
const asking = Semaphore.makeUnsafe(1)
let forgotten = 0
/** WARN(security): Only a verdict main fetched itself lets a change skip main's confirmation, and only for the exact change judged. */
const autoRuns = new Map<string, string>()

const failed = (message: string) => new FolderFailed({ message })

const isWithin = (folder: string, file: string) => {
  const relative = path.relative(folder, file)
  return (
    !path.isAbsolute(relative) &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`)
  )
}

const showBox = (options: MessageBoxOptions, event?: IpcMainInvokeEvent) =>
  Effect.tryPromise({
    catch: () => failed('Tamery could not ask the user.'),
    try: () => {
      const parent =
        (event && BrowserWindow.fromWebContents(event.sender)) ??
        BrowserWindow.getFocusedWindow()
      return parent
        ? dialog.showMessageBox(parent, options)
        : dialog.showMessageBox(options)
    },
  })

const ask = Effect.fn(function* ask(
  folder: string,
  file: string,
  event?: IpcMainInvokeEvent
) {
  const { response } = yield* showBox(
    {
      buttons: [
        "Don't Allow",
        'Allow Once',
        'Allow in This Chat',
        'Always Allow',
      ],
      cancelId: 0,
      defaultId: 0,
      detail: `${file}\n\nThe AI chat can then read every file in ${folder} and its subfolders, and change them on your Run or Auto mode's check. Allow Once covers only this step.`,
      message: 'Let the AI chat use files outside your folder?',
      type: 'question',
    },
    event
  )
  const decision = DECISIONS[response] ?? 'never'
  capture.now({
    event: 'ai_chat_folder_outside_decided',
    properties: { decision },
  })
  return decision
})

const isGranted = (chatId: string, folder: string) =>
  [...store.get('allowed'), ...(chatAllowed.get(chatId) ?? [])].some(
    (allowed) => isWithin(allowed, folder)
  )

/** WARN(security): Only the user's answer in main's own dialog lets a chat past its folder; the window only names the chat. */
const allowFor =
  (chatId: string, event?: IpcMainInvokeEvent): Allow =>
  (folder, file) =>
    Effect.gen(function* allow() {
      if (folder === path.parse(folder).root || folder === homedir()) {
        return yield* failed(
          'The chat never gets a whole disk or home folder. Ask for the folder that holds the file instead.'
        )
      }
      const userData = app.getPath('userData')
      if (isWithin(folder, userData) || isWithin(userData, folder)) {
        return false
      }
      if (isGranted(chatId, folder)) {
        return true
      }
      const asked = forgotten
      const decision = yield* ask(folder, file, event)
      if (asked !== forgotten) {
        return false
      }
      if (decision === 'chat') {
        chatAllowed.set(chatId, [...(chatAllowed.get(chatId) ?? []), folder])
      }
      if (decision === 'always' && !store.get('allowed').includes(folder)) {
        store.set('allowed', [...store.get('allowed'), folder])
      }
      return decision !== 'never'
    }).pipe(Semaphore.withPermit(asking))

const getChangeKey = (change: FileChange) =>
  JSON.stringify([change.toolName, change.path, change.oldText, change.newText])

const confirmFor =
  (toolCallId: string, change: FileChange, event?: IpcMainInvokeEvent) =>
  (file: string) =>
    Effect.gen(function* confirm() {
      if (autoRuns.get(toolCallId) === getChangeKey(change)) {
        autoRuns.delete(toolCallId)
        return
      }
      const isDelete = change.toolName === 'delete_file'
      const { response } = yield* showBox(
        {
          buttons: ['Cancel', isDelete ? 'Move to Trash' : 'Save'],
          cancelId: 0,
          defaultId: 0,
          detail: file,
          message: isDelete
            ? 'Move this file to the Trash for the AI chat?'
            : "Save the AI chat's change to this file?",
          type: 'question',
        },
        event
      )
      capture.now({
        event: 'ai_chat_file_change_confirmed',
        properties: { confirmed: response === 1, tool: change.toolName },
      })
      if (response !== 1) {
        return yield* failed('The user declined this change to a file.')
      }
    })

const trash = (file: string) =>
  Effect.tryPromise({
    catch: () => failed('The file could not be moved to the Trash.'),
    try: () => shell.trashItem(file),
  })

const getFolder = (connectionId: string) => {
  const folder = store.get('folders')[connectionId]
  return folder
    ? {
        allowed: store.get('allowed'),
        name: path.basename(folder.path) || folder.path,
        path: folder.path,
      }
    : null
}

const NO_FOLDER = failed(
  'No folder is picked for this connection on this computer.'
)

interface InChat {
  chatId: string
  connectionId: string
}

interface InChange extends InChat {
  path: string
  toolCallId: string
}

const openFolder = (connectionId: string) => {
  const folder = store.get('folders')[connectionId]
  return folder ? Effect.succeed(folder) : Effect.fail(NO_FOLDER)
}

const inFolder =
  <I, A>(
    work: (
      folder: Folder,
      input: I,
      access: Pick<Access, 'allow'>
    ) => Effect.Effect<A, FolderFailed>
  ) =>
  (input: I & InChat, event?: IpcMainInvokeEvent) =>
    Effect.flatMap(openFolder(input.connectionId), (folder) =>
      work(folder, input, { allow: allowFor(input.chatId, event) })
    )

const change = (
  input: InChange & { newText?: string; oldText?: string | null },
  toolName: FileChange['toolName']
): FileChange => ({
  newText: input.newText ?? null,
  oldText: input.oldText ?? null,
  path: input.path,
  toolName,
})

const accessFor = (
  input: InChange,
  fileChange: FileChange,
  event?: IpcMainInvokeEvent
): Access => ({
  allow: allowFor(input.chatId, event),
  confirm: confirmFor(input.toolCallId, fileChange, event),
  trash,
})

export const folders = {
  clear: (connectionId: string) => {
    autoRuns.clear()
    store.set('folders', omit(store.get('folders'), [connectionId]))
  },
  delete: (input: InChange, event?: IpcMainInvokeEvent) =>
    Effect.flatMap(openFolder(input.connectionId), (folder) =>
      files.delete(
        folder,
        input,
        accessFor(input, change(input, 'delete_file'), event)
      )
    ),
  edit: (
    input: InChange & { newText: string; oldText: string | null },
    event?: IpcMainInvokeEvent
  ) =>
    Effect.flatMap(openFolder(input.connectionId), (folder) =>
      files.edit(
        folder,
        input,
        accessFor(input, change(input, 'edit_file'), event)
      )
    ),
  forget: () => {
    forgotten += 1
    store.set('allowed', [])
    chatAllowed.clear()
  },
  get: getFolder,
  judge: Effect.fn(function* judge(
    input: InChat & {
      change: FileChange
      token: string | null
      toolCallId: string
    }
  ) {
    if (!getFolder(input.connectionId) || !input.token) {
      return null
    }
    const verdict = yield* judgeChange({ ...input, token: input.token })
    if (verdict?.autoRun) {
      autoRuns.set(input.toolCallId, getChangeKey(input.change))
    }
    return verdict
  }),
  list: inFolder(files.list),
  pick: Effect.fn(function* pick(connectionId: string) {
    const picked = yield* Effect.promise(() =>
      pickFile({
        buttonLabel: 'Choose',
        defaultPath: getFolder(connectionId)?.path,
        properties: ['openDirectory', 'createDirectory'],
      })
    )
    if (!picked) {
      return null
    }
    const folder = yield* files.identify(picked)
    autoRuns.clear()
    store.set('folders', { ...store.get('folders'), [connectionId]: folder })
    return getFolder(connectionId)
  }),
  read: inFolder(files.read),
  search: inFolder(files.search),
}
