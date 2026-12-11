import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { McpToolResult } from '@tamery/shared/ai/mcp-servers'
import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { ApiClient } from '~/core/api/api'

import type { WaitingCall } from './waiting-calls'
import { decideCall } from './waiting-calls'

export const DECLINED_MCP = 'The user declined to run this tool.'

/** WARN(security): Every MCP tool waits for Run, even in Auto: a server's `readOnlyHint` is its own claim, and a call can carry chat data out. */
export const mcpToolRuns = {
  decide: Effect.fn(function* decide({
    approved,
    call,
    chat,
    transcript,
  }: {
    approved: boolean
    call: WaitingCall
    chat: Chat<AppUIMessage>
    transcript: AppUIMessage[]
  }) {
    const { getMcpTool } = yield* Effect.promise(
      () => import('~/core/user/mcp-servers')
    )
    const found = yield* Effect.promise(() => getMcpTool(call.toolName))
    // WARN(contract): A tool this app does not list, such as one on another computer, stays pending for the app that lists it.
    if (approved && !found) {
      return
    }
    const original = found?.tool.original ?? null
    const electron = window.electron ?? null
    const run: Effect.Effect<McpToolResult, unknown, ApiClient> =
      !found || original === null || !electron
        ? Effect.andThen(ApiClient, (api) =>
            api.CallMcpTool({ chatId: chat.id, toolCallId: call.toolCallId })
          )
        : Effect.tryPromise({
            catch: toError,
            try: () =>
              electron.mcpServers.call({
                args: call.input,
                serverId: found.server.id,
                tool: original,
              }),
          })
    yield* decideCall({
      approved,
      call,
      chat,
      declined: DECLINED_MCP,
      event: 'ai_chat_mcp_tool_decided',
      run,
      tool: 'mcp',
      transcript,
    })
  }),
}
