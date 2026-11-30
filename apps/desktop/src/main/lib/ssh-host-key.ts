import { Effect } from 'effect'
import type { MessageBoxOptions } from 'electron'
import { BrowserWindow, dialog } from 'electron'

const TRUST = 0
const CANCEL = 1

export const confirmHostKey = Effect.fn(function* confirmHostKey({
  fingerprint,
  host,
  keyType,
}: {
  fingerprint: string
  host: string
  keyType: string
}) {
  const options: MessageBoxOptions = {
    buttons: ['Trust and Connect', 'Cancel'],
    cancelId: CANCEL,
    defaultId: CANCEL,
    detail: `${keyType} key fingerprint:\n${fingerprint}\n\nConnect only if this matches the server's key. Tamery adds it to ~/.ssh/known_hosts.`,
    message: `Trust the SSH host ${host}?`,
    type: 'warning',
  }
  const window = BrowserWindow.getFocusedWindow()
  const { response } = yield* Effect.promise(() =>
    window
      ? dialog.showMessageBox(window, options)
      : dialog.showMessageBox(options)
  )
  return response === TRUST
})
