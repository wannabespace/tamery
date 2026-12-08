import type { McpReply, McpRequest, McpSource } from '@tamery/shared/ai/mcp'
import { toError } from '@tamery/shared/utils'
import { Effect, Schedule } from 'effect'
import { BrowserWindow, MessageChannelMain } from 'electron'

import { McpFailed, McpIdle, McpStarting } from '../errors'
import { backgroundWindow } from '../windows/background-window'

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
    const windows = BrowserWindow.getAllWindows()
    // WARN(engine): A page still loading has no preload listening yet, so a request posted to it is never answered.
    const loaded = windows.filter((window) => !window.webContents.isLoading())
    for (const window of loaded) {
      const reply = yield* ask(window, request)
      if ('error' in reply) {
        return yield* new McpFailed({ message: reply.error })
      }
      if ('result' in reply) {
        return reply.result as Awaited<ReturnType<McpSource[Method]>>
      }
    }
    return yield* Effect.fail(
      loaded.length < windows.length ? new McpStarting() : new McpIdle()
    )
  })

export const askRenderer = <Method extends McpRequest['method']>(
  request: Extract<McpRequest, { method: Method }>
) =>
  backgroundWindow.open.pipe(
    Effect.andThen(askServing(request)),
    Effect.retry({
      schedule: Schedule.spaced('250 millis').pipe(
        Schedule.upTo({ duration: '30 seconds' })
      ),
      while: (error) =>
        error._tag === 'McpStarting' ||
        (error._tag === 'McpIdle' && backgroundWindow.isBooting),
    })
  )
