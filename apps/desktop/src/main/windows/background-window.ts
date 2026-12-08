import { Clock, Effect, Ref } from 'effect'
import { app, BrowserWindow } from 'electron'

import { capture } from './capture'

const BOOT_MS = 30_000

const state = Ref.makeUnsafe<{
  background: { openedAt: number; window: BrowserWindow } | null
  openHidden: (() => BrowserWindow) | null
  quitting: boolean
}>({ background: null, openHidden: null, quitting: false })

const forget = (window: BrowserWindow) =>
  Effect.runSync(
    Ref.update(state, (current) =>
      current.background?.window === window
        ? { ...current, background: null }
        : current
    )
  )

export const backgroundWindow = {
  isBooting: Effect.gen(function* isBooting() {
    const { background } = yield* Ref.get(state)
    const now = yield* Clock.currentTimeMillis
    return background !== null && now - background.openedAt < BOOT_MS
  }),
  isOnly: Effect.map(Ref.get(state), ({ background }) =>
    BrowserWindow.getAllWindows().every(
      (window) => window === background?.window
    )
  ),
  open: Effect.gen(function* open() {
    const { openHidden, quitting } = yield* Ref.get(state)
    if (!openHidden || quitting || BrowserWindow.getAllWindows().length > 0) {
      return
    }
    const window = openHidden()
    const openedAt = yield* Clock.currentTimeMillis
    yield* Ref.update(state, (current) => ({
      ...current,
      background: { openedAt, window },
    }))
    window.once('show', () => forget(window))
    window.once('closed', () => forget(window))
    capture.later({ event: 'mcp_background_window_opened' })
  }),
  quitting: Effect.map(Ref.get(state), ({ quitting }) => quitting),
  setup: (openHidden: () => BrowserWindow) => {
    Effect.runSync(Ref.update(state, (current) => ({ ...current, openHidden })))
    app.once('before-quit', () =>
      Effect.runSync(
        Ref.update(state, (current) => ({ ...current, quitting: true }))
      )
    )
  },
}
