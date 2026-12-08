import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH } from '@tamery/shared/constants'
import type { UpdatesStatus } from '@tamery/shared/desktop/updates'
import { Effect, Result } from 'effect'
import type { Rectangle } from 'electron'
import { app, BrowserWindow, ipcMain, screen, session, shell } from 'electron'
import Store from 'electron-store'

import { initElectronEvents } from './ipc/events'
import { registerHandlers } from './ipc/register-handlers'
import { Mcp } from './mcp/mcp'
import { MachineHost } from './processes/machine-host'
import { QueryProcess } from './processes/query-process'
import { runtime } from './runtime'
import { restoreDockIcon, windowIcon } from './windows/app-icon'
import { backgroundWindow } from './windows/background-window'
import { capture } from './windows/capture'
import { setupProtocolHandler } from './windows/deep-link'
import { buildMenu } from './windows/menu'
import { autoUpdater } from './windows/todesktop'
import { tray } from './windows/tray'

const QUIT_WAIT_MS = 3000
const DEBUGGING_SWITCHES = ['remote-debugging-port', 'remote-debugging-pipe']
if (
  app.isPackaged &&
  DEBUGGING_SWITCHES.some((name) => app.commandLine.hasSwitch(name))
) {
  app.exit(1)
}

const RENDERER_INDEX = path.join(import.meta.dirname, './renderer/index.html')

// WARN(security): The preload runs in whatever page a window navigates to, so anything that is not the app itself must never reach it or IPC.
const isAppUrl = (url: string) => {
  const parsed = URL.parse(url)
  if (!parsed) {
    return false
  }
  if (!app.isPackaged) {
    return parsed.origin === URL.parse(`${process.env.WEB_URL}`)?.origin
  }
  return (
    parsed.protocol === 'file:' &&
    path.relative(fileURLToPath(parsed), RENDERER_INDEX) === ''
  )
}

initElectronEvents(isAppUrl)

export const store = new Store<{
  bounds?: Rectangle
  fullscreen?: boolean
  maximized?: boolean
}>()

const NEW_WINDOW_OFFSET = 28

let mainWindow: BrowserWindow | null = null

// WARN(security): Any other scheme could launch a local app, and cursor: and vscode: allow only MCP install links, or a chat answer could drive those editors.
const EXTERNAL_URL_PREFIXES = [
  'http://',
  'https://',
  'cursor://anysphere.cursor-deeplink/mcp/install?',
  'vscode:mcp/install?',
]

// WARN(security): Without a handler Electron grants every permission, so this allowlist is the only gate.
const ALLOWED_PERMISSIONS = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
])

const isAppMicrophone = (url: string, mediaTypes: string[] = []) =>
  isAppUrl(url) &&
  mediaTypes.length > 0 &&
  mediaTypes.every((type) => type === 'audio')

const restrictPermissions = () => {
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, grant, details) =>
      grant(
        ALLOWED_PERMISSIONS.has(permission) ||
          (permission === 'media' &&
            'mediaTypes' in details &&
            isAppMicrophone(details.requestingUrl, details.mediaTypes))
      )
  )
  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission, _origin, details) =>
      ALLOWED_PERMISSIONS.has(permission) ||
      (permission === 'media' &&
        !!webContents &&
        isAppMicrophone(
          webContents.getURL(),
          details.mediaType ? [details.mediaType] : undefined
        ))
  )
}

const stayInApp = (event: Electron.Event<{ url: string }>) => {
  if (!isAppUrl(event.url)) {
    event.preventDefault()
  }
}

const openExternal = async (win: BrowserWindow, url: string) => {
  const opened = await Effect.runPromise(
    Effect.tryPromise(() => shell.openExternal(url)).pipe(Effect.result)
  )
  if (Result.isFailure(opened)) {
    win.webContents.send('toast', {
      description:
        'No app on this computer opens it. Install the app, or copy the config instead.',
      message: "Couldn't open the link",
      type: 'error',
    })
  }
}

export const createWindow = (route?: string, { show = true } = {}) => {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize

  const isMac = process.platform === 'darwin'
  const isFirstWindow = BrowserWindow.getAllWindows().length === 0

  const win = new BrowserWindow({
    focusable: true,
    height,
    icon: windowIcon(),
    minHeight: MIN_WINDOW_HEIGHT,
    minWidth: MIN_WINDOW_WIDTH,
    show,
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 16, y: 13 },
    width,
    ...(!isMac && {
      titleBarOverlay: {
        color: '#00000000',
        height: 39,
        symbolColor: '#a1a1aa',
      },
    }),
    ...(isMac && {
      backgroundColor: '#00000000',
      vibrancy: 'under-window',
      visualEffectState: 'active',
    }),
    webPreferences: {
      preload: path.join(import.meta.dirname, './preload.cjs'),
      sandbox: true,
    },
  })

  mainWindow = win

  const bounds = store.get('bounds')

  if (bounds) {
    win.setBounds(
      isFirstWindow
        ? bounds
        : {
            ...bounds,
            x: bounds.x + NEW_WINDOW_OFFSET,
            y: bounds.y + NEW_WINDOW_OFFSET,
          }
    )
  }

  win.webContents.on('will-navigate', stayInApp)
  win.webContents.on('will-redirect', stayInApp)

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (EXTERNAL_URL_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      void openExternal(win, url)
    }
    return { action: 'deny' }
  })

  const writeBounds = () => {
    if (!win.isFullScreen() && !win.isMinimized()) {
      store.set('bounds', win.getNormalBounds())
      store.set('maximized', win.isMaximized())
    }
    store.set('fullscreen', win.isFullScreen())
  }

  let saveBoundsTimeout: NodeJS.Timeout | null = null
  const saveBounds = () => {
    saveBoundsTimeout =
      saveBoundsTimeout?.refresh() ??
      setTimeout(() => {
        if (!win.isDestroyed()) {
          writeBounds()
        }
      }, 300)
  }

  let tracksBounds = false
  const restoreAndTrackBounds = () => {
    tracksBounds = true
    if (store.get('maximized', false)) {
      win.maximize()
    }
    if (store.get('fullscreen', false)) {
      win.setFullScreen(true)
    }
    win.on('move', saveBounds)
    win.on('resize', saveBounds)
    win.on('enter-full-screen', saveBounds)
    win.on('leave-full-screen', saveBounds)
  }

  if (isFirstWindow && show) {
    restoreAndTrackBounds()
  } else if (isFirstWindow) {
    // WARN(engine): maximize() and setFullScreen() show a hidden window, and a never-shown one must not save its bounds over the user's.
    win.once('show', restoreAndTrackBounds)
  }

  const sendFullscreen = () =>
    win.webContents.send('fullscreen-changed', win.isFullScreen())
  win.on('enter-full-screen', sendFullscreen)
  win.on('leave-full-screen', sendFullscreen)
  win.webContents.on('did-finish-load', sendFullscreen)

  const sendFocus = () => win.webContents.send('focus-changed', win.isFocused())
  win.on('blur', sendFocus)
  win.webContents.on('did-finish-load', sendFocus)

  win.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) {
      runtime.runFork(
        Effect.andThen(
          QueryProcess,
          (queryProcess) => queryProcess.resetTransactions
        )
      )
    }
  })

  win.on('close', () => {
    if (saveBoundsTimeout) {
      clearTimeout(saveBoundsTimeout)
      saveBoundsTimeout = null
    }

    if (tracksBounds) {
      writeBounds()
    }

    if (mainWindow === win) {
      mainWindow = null
    }
  })

  win.on('closed', () =>
    Effect.runFork(
      tray.keepServingOrQuit(
        () => runtime.runSync(Mcp).status().state === 'running'
      )
    )
  )

  win.on('ready-to-show', () => {
    if (show) {
      win.show()
    }
  })

  win.webContents.on('did-finish-load', () => capture.sendPending(win))

  win.on('focus', () => {
    mainWindow = win
    buildMenu({ onNewWindow: createWindow })
    sendFocus()
  })

  if (app.isPackaged) {
    win.loadFile(RENDERER_INDEX, route ? { hash: route } : undefined)
  } else {
    if (show) {
      win.webContents.openDevTools()
    }
    win.loadURL(`${process.env.WEB_URL}${route ? `#${route}` : ''}`)
  }

  return win
}

app.on('ready', () => {
  restrictPermissions()
  restoreDockIcon()
  createWindow()

  registerHandlers(
    { ipcMain, isAppUrl, runtime },
    'app.openWindow',
    (route: string) => {
      createWindow(route)
    }
  )

  setupProtocolHandler(createWindow)
  backgroundWindow.setup(() => createWindow(undefined, { show: false }))
  app.on('browser-window-focus', tray.hide)
  app.once('before-quit', tray.hide)

  runtime.runFork(
    Effect.all(
      [
        Effect.andThen(Mcp, (mcp) => mcp.restore),
        Effect.andThen(MachineHost, (machine) => machine.restore),
      ],
      { concurrency: 'unbounded' }
    )
  )
})

// WARN(race): Disposing the runtime stops every agent process and takes back the MCP token it borrowed; bounded so a stuck release never keeps the app open.
app.once('will-quit', (event) => {
  event.preventDefault()
  Effect.runFork(
    Effect.promise(() => runtime.dispose()).pipe(
      Effect.raceFirst(Effect.sleep(QUIT_WAIT_MS)),
      Effect.ensuring(Effect.sync(() => app.quit()))
    )
  )
})

// WARN(engine): Without a listener Electron quits on its own once every window closes; each window's `closed` decides instead.
app.on('window-all-closed', () => null)

app.on('activate', () => {
  const windows = BrowserWindow.getAllWindows()
  if (windows.length === 0) {
    createWindow()
  } else if (!windows.some((win) => win.isVisible())) {
    windows[0]?.show()
  }
})

export const sendToast = ({
  message,
  description,
  type,
  duration,
}: {
  message: string
  description?: string
  type: 'success' | 'error' | 'info' | 'warning'
  duration?: number
}) => {
  mainWindow?.webContents.send('toast', {
    description,
    duration,
    message,
    type,
  })
}

const sendUpdatesStatus = (status: UpdatesStatus, message?: string) => {
  mainWindow?.webContents.send('updates-status', { message, status })
}

autoUpdater?.on('checking-for-update', () => {
  sendUpdatesStatus('checking')
})
autoUpdater?.on('update-available', () => {
  sendUpdatesStatus('downloading')
})
autoUpdater?.on('update-not-available', () => {
  sendUpdatesStatus('no-updates')
})
autoUpdater?.on('error', (e) => {
  sendUpdatesStatus('error', e.message.split('\n')[0])
})
autoUpdater?.on('download-progress', () => {
  sendUpdatesStatus('downloading')
})
autoUpdater?.on('update-downloaded', () => {
  sendUpdatesStatus('ready')
})
