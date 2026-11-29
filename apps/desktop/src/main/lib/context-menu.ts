import type {
  MenuPopupRequest,
  MenuPopupResult,
  NativeMenuNode,
} from '@tamery/shared/context-menu'
import type { IpcMainInvokeEvent, MenuItemConstructorOptions } from 'electron'
import { BrowserWindow, Menu, nativeImage } from 'electron'

// oxlint-disable-next-line tamery/no-comments
// `click` can fire after the close `callback` on some platforms; a late click gets this long to win.
const CLOSE_RESOLVE_DELAY_MS = 150

const symbolIcon = (symbol?: string) =>
  symbol && process.platform === 'darwin'
    ? nativeImage.createMenuSymbol(symbol)
    : undefined

export const popupNativeContextMenu = (
  { items, position }: MenuPopupRequest,
  event?: IpcMainInvokeEvent
): Promise<MenuPopupResult> =>
  // oxlint-disable-next-line promise/avoid-new -- Electron's Menu.popup resolves via callback
  new Promise((resolve) => {
    let settled = false
    const settle = (id: MenuPopupResult) => {
      if (settled) {
        return
      }
      settled = true
      resolve(id)
    }

    const toTemplate = (
      nodes: NativeMenuNode[]
    ): MenuItemConstructorOptions[] =>
      nodes.map((node) => {
        switch (node.type) {
          case 'separator': {
            return { type: 'separator' }
          }
          case 'label': {
            return process.platform === 'darwin'
              ? { label: node.label, type: 'header' }
              : { enabled: false, label: node.label }
          }
          case 'submenu': {
            return {
              enabled: node.enabled !== false,
              icon: symbolIcon(node.symbol),
              label: node.label,
              submenu: toTemplate(node.items),
            }
          }
          case 'item': {
            return {
              accelerator: node.accelerator,
              checked: node.checked,
              click: () => settle(node.id),
              enabled: node.enabled !== false,
              icon: symbolIcon(node.symbol),
              label: node.label,
              registerAccelerator: false,
              type: node.kind ?? 'normal',
            }
          }
          default: {
            throw new Error(
              `Unknown context menu node: ${JSON.stringify(node)}`
            )
          }
        }
      })

    const window =
      (event && BrowserWindow.fromWebContents(event.sender)) ??
      BrowserWindow.getFocusedWindow() ??
      undefined

    const zoom = event?.sender.getZoomFactor() ?? 1

    Menu.buildFromTemplate(toTemplate(items)).popup({
      callback: () => setTimeout(() => settle(null), CLOSE_RESOLVE_DELAY_MS),
      window: window ?? undefined,
      ...(position && {
        x: Math.round(position.x * zoom),
        y: Math.round(position.y * zoom),
      }),
    })
  })
