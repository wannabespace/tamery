import { homedir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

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
import type { LocalChange } from './judge'
import { judgeChange } from './judge'

/** WARN(security): A folder enters only through main's own dialog: a window names one by connection id and never hands main a path to it. */
const store = createPrivateStore<{
  allowed: string[]
  auto: boolean
  folders: Record<string, Folder>
}>({
  defaults: { allowed: [], auto: false, folders: {} },
  name: 'chat-folders',
})

const DECISIONS = ['never', 'once', 'chat', 'always'] as const

const chatAllowed = new Map<string, string[]>()
const asking = Semaphore.makeUnsafe(1)
let forgotten = 0
/** WARN(security): Only a verdict main fetched itself, in Auto turned on through main's dialog, skips main's confirmation, for the exact folder, chat and change. */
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

interface InChat {
  chatId: string
  connectionId: string
}

interface InCall extends InChat {
  toolCallId: string
}

const getVerdictKey = ({ chatId, connectionId }: InChat, change: LocalChange) =>
  JSON.stringify([
    connectionId,
    chatId,
    ...(change.toolName === 'run_command'
      ? [change.toolName, change.command]
      : [change.toolName, change.path, change.oldText, change.newText]),
  ])

const QUESTIONS = {
  delete_file: {
    button: 'Move to Trash',
    declined: 'The user declined this change to a file.',
    message: 'Move this file to the Trash for the AI chat?',
  },
  edit_file: {
    button: 'Save',
    declined: 'The user declined this change to a file.',
    message: "Save the AI chat's change to this file?",
  },
  run_command: {
    button: 'Run',
    declined: 'The user declined to run this command.',
    message: 'Run this command for the AI chat?',
  },
}

const confirmFor =
  (call: InCall, change: LocalChange, event?: IpcMainInvokeEvent) =>
  (detail: string) =>
    Effect.gen(function* confirm() {
      const judged = autoRuns.get(call.toolCallId)
      autoRuns.delete(call.toolCallId)
      if (store.get('auto') && judged === getVerdictKey(call, change)) {
        return
      }
      const { button, declined, message } = QUESTIONS[change.toolName]
      const { response } = yield* showBox(
        {
          buttons: ['Cancel', button],
          cancelId: 0,
          defaultId: 0,
          detail,
          message,
          type: 'question',
        },
        event
      )
      capture.now({
        event: 'ai_chat_file_change_confirmed',
        properties: { confirmed: response === 1, tool: change.toolName },
      })
      if (response !== 1) {
        return yield* failed(declined)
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
        shell:
          process.platform === 'win32' ? ('cmd' as const) : ('sh' as const),
      }
    : null
}

const NO_FOLDER = failed(
  'No folder is picked for this connection on this computer.'
)

const SHOWABLE = /^[\P{C}\n\t]{1,2000}$/u
const COMMAND_LINES = 20

/** WARN(security): A hidden character, a line separator or a gap of lines or spaces could show the user another command than the one that runs, or hide its end. */
const isShowable = (command: string) =>
  SHOWABLE.test(command) &&
  !/[\p{Zl}\p{Zp}]|\n[ \t]*\n|[ \t]{40}/u.test(command) &&
  command.split('\n').length <= COMMAND_LINES

interface InChange extends InCall {
  path: string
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
  toolName: 'delete_file' | 'edit_file'
): LocalChange => ({
  newText: input.newText ?? null,
  oldText: input.oldText ?? null,
  path: input.path,
  toolName,
})

const accessFor = (
  input: InChange,
  localChange: LocalChange,
  event?: IpcMainInvokeEvent
): Access => ({
  allow: allowFor(input.chatId, event),
  confirm: confirmFor(input, localChange, event),
  trash,
})

/** WARN(security): Gives the folder to run a command in only once main confirmed that exact command or fetched its verdict. */
export const confirmCommand = Effect.fn(function* confirmCommand(
  call: InCall & { command: string },
  event?: IpcMainInvokeEvent
) {
  const root = yield* Effect.flatMap(openFolder(call.connectionId), files.open)
  if (!isShowable(call.command)) {
    return yield* failed(
      'A command is up to 2,000 plain characters on 20 lines, with no blank lines or long runs of spaces. Put a longer one in a script file.'
    )
  }
  const confirm = confirmFor(
    call,
    { command: call.command, toolName: 'run_command' },
    event
  )
  yield* confirm(
    `It runs in ${root} as you, with your files and credentials:\n\n${call.command}`
  )
  return root
})

export const forgetVerdict = (toolCallId: string) => {
  autoRuns.delete(toolCallId)
}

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
  isAuto: () => store.get('auto'),
  judge: Effect.fn(function* judge(
    input: InCall & { change: LocalChange; token: string | null }
  ) {
    if (!store.get('auto') || !getFolder(input.connectionId) || !input.token) {
      return null
    }
    const verdict = yield* judgeChange({ ...input, token: input.token })
    if (verdict?.autoRun && store.get('auto')) {
      autoRuns.set(input.toolCallId, getVerdictKey(input, input.change))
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
  setAuto: Effect.fn(function* setAuto(
    auto: boolean,
    event?: IpcMainInvokeEvent
  ) {
    if (!auto) {
      autoRuns.clear()
    }
    if (auto && !store.get('auto')) {
      const { response } = yield* showBox(
        {
          buttons: ['Cancel', 'Turn On Auto'],
          cancelId: 0,
          defaultId: 0,
          detail:
            "The AI chat then changes files in your folders and runs commands there without asking when Tamery's check rates them safe, as you, with your files and credentials. Risky ones still wait for your Run.",
          message: 'Let Auto mode change files and run commands on its own?',
          type: 'warning',
        },
        event
      )
      capture.now({
        event: 'ai_chat_auto_mode_confirmed',
        properties: { confirmed: response === 1 },
      })
      if (response !== 1) {
        return false
      }
    }
    store.set('auto', auto)
    return auto
  }),
}
