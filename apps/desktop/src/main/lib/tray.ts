import { app, Menu, Tray } from 'electron'

import { trayIcon } from './app-icon'
import { focusMainWindow } from './deep-link'

let current: Tray | null = null
let quitting = false

const hide = () => {
  current?.destroy()
  current = null
}

app.once('before-quit', () => {
  quitting = true
  hide()
})

export const tray = {
  hide,
  show: () => {
    if (current || quitting) {
      return
    }
    current = new Tray(trayIcon())
    current.setToolTip('Tamery: the MCP server is running')
    current.setContextMenu(
      Menu.buildFromTemplate([
        { click: () => focusMainWindow(), label: 'Open Tamery' },
        { type: 'separator' },
        { click: () => app.quit(), label: 'Quit Tamery' },
      ])
    )
    current.on('click', () => focusMainWindow())
  },
}
