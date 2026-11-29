import type { McpReply, McpRequest, McpSource } from '@tamery/shared/mcp'
import { Effect } from 'effect'
import { BrowserWindow, MessageChannelMain } from 'electron'

import { McpFailed } from '../errors'

const ask = (window: BrowserWindow, request: McpRequest) =>
  Effect.callback<McpReply, McpFailed>((resume) => {
    const { port1, port2 } = new MessageChannelMain()
    port1.once('message', ({ data }: { data: McpReply }) => {
      port1.close()
      resume(Effect.succeed(data))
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
    window.webContents.postMessage('mcp.request', request, [port2])
    return Effect.sync(() => port1.postMessage('abort'))
  })

export const askRenderer = <Method extends McpRequest['method']>(
  request: Extract<McpRequest, { method: Method }>
) =>
  Effect.gen(function* askWindows() {
    for (const window of BrowserWindow.getAllWindows()) {
      const reply = yield* ask(window, request)
      if ('error' in reply) {
        return yield* new McpFailed({ message: reply.error })
      }
      if ('result' in reply) {
        return reply.result as Awaited<ReturnType<McpSource[Method]>>
      }
    }
    return yield* new McpFailed({ message: 'Open Tamery and sign in first.' })
  })
