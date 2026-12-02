import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { McpToolResult } from '@tamery/shared/mcp-servers'
import { toError } from '@tamery/shared/utils'
import { Cause, Effect, Exit } from 'effect'
import { createStore } from 'seitu'

import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'

import { toolCallClaims } from './tool-call-claim'

type AppChat = Chat<AppUIMessage>

interface AppCall {
  input: unknown
  toolCallId: string
  toolName: string
}

export const DECLINED_APP = 'The user declined to run this tool.'

export const runningAppCallsStore = createStore<Record<string, true>>({})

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

const callTool = Effect.fn(function* callTool(chat: AppChat, call: AppCall) {
  const { getMcpTool } = yield* Effect.promise(
    () => import('~/core/user/mcp-servers')
  )
  const found = yield* Effect.promise(() => getMcpTool(call.toolName))
  if (!found?.server.local) {
    return yield* api.ai.callMcpTool(
      { chatId: chat.id, toolCallId: call.toolCallId },
      { context: { silent: true } }
    )
  }
  const { electron } = window
  if (!electron || !found.tool.original) {
    return yield* Effect.fail(
      new Error(
        `${found.server.name} runs only in the desktop app where it was added.`
      )
    )
  }
  const { original } = found.tool
  return yield* Effect.tryPromise({
    catch: toError,
    try: () =>
      electron.mcpServers.call({
        args: call.input,
        serverId: found.server.id,
        tool: original,
      }),
  })
})

/** WARN(security): Every MCP tool waits for Run, even in Auto: a server's `readOnlyHint` is its own claim, and a call can carry chat data out. */
export const mcpToolRuns = {
  decide: Effect.fn(function* decide({
    approved,
    call,
    chat,
    transcript,
  }: {
    approved: boolean
    call: AppCall
    chat: AppChat
    transcript: AppUIMessage[]
  }) {
    if (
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
    posthog.capture('ai_chat_app_tool_decided', { approved })
    if (!approved) {
      answer(chat, call.toolName, call.toolCallId, { errorText: DECLINED_APP })
      return
    }
    runningAppCallsStore.set((calls) => ({ ...calls, [call.toolCallId]: true }))
    const result = yield* Effect.exit(callTool(chat, call)).pipe(
      Effect.ensuring(
        Effect.sync(() =>
          runningAppCallsStore.set(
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
