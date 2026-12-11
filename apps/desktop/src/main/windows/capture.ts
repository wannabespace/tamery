import { BrowserWindow } from 'electron'
import Store from 'electron-store'

export type DesktopCapture =
  | {
      event: 'ai_chat_file_change_confirmed'
      properties: {
        confirmed: boolean
        tool: 'delete_file' | 'edit_file' | 'run_command'
      }
    }
  | {
      event: 'ai_chat_auto_mode_confirmed'
      properties: { confirmed: boolean }
    }
  | {
      event: 'ai_chat_folder_outside_decided'
      properties: { decision: 'always' | 'chat' | 'never' | 'once' }
    }
  | { event: 'mcp_background_window_opened' }
  | { event: 'tray_used'; properties: { action: 'open' | 'quit' } }

const store = new Store<{ pending: DesktopCapture[] }>({
  defaults: { pending: [] },
  name: 'captures',
})

const later = (payload: DesktopCapture) =>
  store.set('pending', [...store.get('pending'), payload])

export const capture = {
  later,
  now: (payload: DesktopCapture) => {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) => !candidate.webContents.isLoading()
    )
    if (!window) {
      later(payload)
      return
    }
    window.webContents.send('capture', payload)
  },
  sendPending: (window: BrowserWindow) => {
    const pending = store.get('pending')
    if (pending.length === 0) {
      return
    }
    store.set('pending', [])
    for (const payload of pending) {
      window.webContents.send('capture', payload)
    }
  },
}
