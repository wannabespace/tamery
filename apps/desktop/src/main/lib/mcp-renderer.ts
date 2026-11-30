import type { McpReply, McpRequest, McpSource } from '@tamery/shared/mcp'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'
import { BrowserWindow, MessageChannelMain } from 'electron'

import { McpFailed } from '../errors'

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
