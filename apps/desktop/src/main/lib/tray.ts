import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { Effect, Ref } from 'effect'
import { app, Menu, Tray } from 'electron'

import { trayIcon } from './app-icon'
import { backgroundWindow } from './background-window'
import { capture } from './capture'
import { focusMainWindow } from './deep-link'

const current = Ref.makeUnsafe<Tray | null>(null)

// WARN(engine): Linux draws a tray icon only through a StatusNotifier host; without one (stock GNOME) the icon is silently missing and Tamery unreachable.
const hasTrayHost = Effect.suspend(() =>
  process.platform === 'linux'
    ? Effect.tryPromise(() =>
        promisify(execFile)(
          'dbus-send',
          [
            '--session',
            '--print-reply',
            '--dest=org.freedesktop.DBus',
            '/org/freedesktop/DBus',
            'org.freedesktop.DBus.NameHasOwner',
            'string:org.kde.StatusNotifierWatcher',
          ],
          { timeout: 2000 }
        )
      ).pipe(
        Effect.map(({ stdout }) => stdout.includes('boolean true')),
        Effect.catch(() => Effect.succeed(false))
      )
    : Effect.succeed(true)
)

const open = () => {
  focusMainWindow()
  capture.now({ event: 'tray_used', properties: { action: 'open' } })
}

const show = Effect.andThen(Ref.get(current), (shown) => {
  if (shown) {
    return Effect.void
  }
  const created = new Tray(trayIcon())
  created.setToolTip('Tamery: the MCP server is running')
  created.setContextMenu(
    Menu.buildFromTemplate([
      { click: open, label: 'Open Tamery' },
      { type: 'separator' },
      {
        click: () => {
          capture.later({ event: 'tray_used', properties: { action: 'quit' } })
          app.quit()
        },
        label: 'Quit Tamery',
      },
    ])
  )
  created.on('click', open)
  return Ref.set(current, created)
})

const isLeftAlone = Effect.gen(function* isLeftAlone() {
  return !(yield* backgroundWindow.quitting) && (yield* backgroundWindow.isOnly)
})

export const tray = {
  hide: () => Effect.runSync(Ref.getAndSet(current, null))?.destroy(),
  keepServingOrQuit: (isMcpRunning: () => boolean) =>
    Effect.gen(function* keepServingOrQuit() {
      if (process.platform === 'darwin' || !(yield* isLeftAlone)) {
        return
      }
      const keep = isMcpRunning() && (yield* hasTrayHost)
      if (!(yield* isLeftAlone)) {
        return
      }
      if (keep) {
        return yield* show
      }
      app.quit()
    }),
}
