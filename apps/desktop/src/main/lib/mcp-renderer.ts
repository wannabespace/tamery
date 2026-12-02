import type { McpReply, McpRequest, McpSource } from '@tamery/shared/mcp'
import { toError } from '@tamery/shared/utils'
import { Effect, Schedule } from 'effect'
import { BrowserWindow, MessageChannelMain } from 'electron'

import { McpFailed, McpIdle } from '../errors'

const BACKGROUND_BOOT_MS = 30_000

let openHidden: (() => BrowserWindow) | null = null
let background: { openedAt: number; window: BrowserWindow } | null = null

export const backgroundWindow = {
  isOnly: () =>
    BrowserWindow.getAllWindows().every(
      (window) => window === background?.window
    ),
  setup: (open: () => BrowserWindow) => {
    openHidden = open
  },
}

const openBackground = () => {
  if (!openHidden || BrowserWindow.getAllWindows().length > 0) {
    return
  }
  const window = openHidden()
  const forget = () => {
    if (background?.window === window) {
      background = null
    }
  }
  background = { openedAt: Date.now(), window }
  window.once('show', forget)
  window.once('closed', forget)
}

const ask = (window: BrowserWindow, request: McpRequest) =>
  Effect.callback<McpReply, McpFailed>((resume) => {
    const { port1, port2 } = new MessageChannelMain()
    port1.once('message', ({ data }: { data: McpReply }) => {
      resume(Effect.succeed(data))
      port1.close()
    })
    port1.once('close', () =>
      resume(
        Effect.fail(
          new McpFailed({
            message: 'The Tamery window closed before answering.',
          })
        )
      )
    )
    port1.start()
    try {
      window.webContents.postMessage('mcp.request', request, [port2])
    } catch (error) {
      resume(Effect.fail(new McpFailed({ message: toError(error).message })))
      port1.close()
    }
    return Effect.sync(() => {
      port1.postMessage('abort')
      port1.close()
    })
  })

const askServing = <Method extends McpRequest['method']>(
  request: Extract<McpRequest, { method: Method }>
) =>
  Effect.gen(function* askWindows() {
    for (const window of BrowserWindow.getAllWindows()) {
      // WARN(engine): A page still loading has no preload listening yet, so a request posted to it is never answered.
      if (window.webContents.isLoading()) {
        continue
      }
      const reply = yield* ask(window, request)
      if ('error' in reply) {
        return yield* new McpFailed({ message: reply.error })
      }
      if ('result' in reply) {
        return reply.result as Awaited<ReturnType<McpSource[Method]>>
      }
    }
    return yield* new McpIdle()
  })

export const askRenderer = <Method extends McpRequest['method']>(
  request: Extract<McpRequest, { method: Method }>
) =>
  Effect.sync(openBackground).pipe(
    Effect.andThen(askServing(request)),
    Effect.retry({
      schedule: Schedule.spaced('250 millis'),
      while: (error) =>
        error._tag === 'McpIdle' &&
        background !== null &&
        Date.now() - background.openedAt < BACKGROUND_BOOT_MS,
    })
  )
