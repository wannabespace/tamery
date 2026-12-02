import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { McpToolResult } from '@tamery/shared/mcp-servers'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { toError } from '@tamery/shared/utils'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'

import { toolCallClaims } from './tool-call-claim'

type AppChat = Chat<AppUIMessage>

interface McpCall {
  input: unknown
  toolCallId: string
  toolName: string
}

export const DECLINED_MCP = 'The user declined to run this tool.'

export const runningMcpCallsStore = createStore<Record<string, true>>({})

// WARN(cast): The SDK types `addToolOutput` over static tools only; it finds a dynamic call by its id at runtime.
const answer = (
  chat: AppChat,
  toolName: string,
  toolCallId: string,
  result: { errorText: string } | { output: McpToolResult }
) => {
  void chat.addToolOutput({
    ...result,
    ...('errorText' in result && { state: 'output-error' }),
    tool: toolName,
    toolCallId,
  } as never)
}

/** WARN(security): Every MCP tool waits for Run, even in Auto: a server's `readOnlyHint` is its own claim, and a call can carry chat data out. */
export const mcpToolRuns = {
  decide: Effect.fn(function* decide({
    approved,
    call,
    chat,
    transcript,
  }: {
    approved: boolean
    call: McpCall
    chat: AppChat
    transcript: AppUIMessage[]
  }) {
    const { getMcpTool } = yield* Effect.promise(
      () => import('~/core/user/mcp-servers')
    )
    const found = yield* Effect.promise(() => getMcpTool(call.toolName))
    // WARN(contract): A tool this app does not list, such as one on another computer, stays pending for the app that lists it.
    if (
      (approved && !found) ||
      !toolCallClaims.decide(chat, call.toolCallId, transcript) ||
      !(yield* toolCallClaims.claim(
        chat.id,
        call.toolCallId,
        call.toolName,
        true
      ))
    ) {
      return
    }
    posthog.capture('ai_chat_mcp_tool_decided', { approved })
    if (!approved || !found) {
      answer(chat, call.toolName, call.toolCallId, { errorText: DECLINED_MCP })
      return
    }
    runningMcpCallsStore.set((calls) => ({ ...calls, [call.toolCallId]: true }))
    const { original } = found.tool
    const electron = original === null ? null : (window.electron ?? null)
    const run: Effect.Effect<McpToolResult, unknown> =
      original === null || !electron
        ? api.ai
            .callMcpTool({ chatId: chat.id, toolCallId: call.toolCallId })
            .pipe(Effect.provideService(SilentFailures, true))
        : Effect.tryPromise({
            catch: toError,
            try: () =>
              electron.mcpServers.call({
                args: call.input,
                serverId: found.server.id,
                tool: original,
              }),
          })
    const result = yield* Effect.exit(run).pipe(
      Effect.ensuring(
        Effect.sync(() =>
          runningMcpCallsStore.set(
            ({ [call.toolCallId]: _done, ...calls }) => calls
          )
        )
      )
    )
    posthog.capture('ai_chat_tool_run', {
      success: Exit.isSuccess(result),
      tool: 'mcp',
    })
    answer(
      chat,
      call.toolName,
      call.toolCallId,
      Exit.isSuccess(result)
        ? { output: result.value }
        : { errorText: toError(Cause.squash(result.cause)).message }
    )
  }),
}
