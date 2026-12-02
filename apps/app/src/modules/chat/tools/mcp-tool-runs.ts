import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import type { McpToolResult } from '@tamery/shared/mcp-servers'
import { MCP_TOOL_PREFIX } from '@tamery/shared/mcp-servers'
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

const loadServers = Effect.promise(() => import('~/core/user/mcp-servers'))

const callTool = Effect.fn(function* callTool(
  chat: AppChat,
  call: AppCall,
  approved: boolean
) {
  const { getMcpAccess, getMcpTool } = yield* loadServers
  const found = yield* Effect.promise(() => getMcpTool(call.toolName))
  if (!found?.server.local) {
    return yield* api.ai.callMcpTool(
      { approved, chatId: chat.id, toolCallId: call.toolCallId },
      { context: { silent: true } }
    )
  }
  const server = (yield* Effect.promise(getMcpAccess)).find(
    ({ id }) => id === found.server.id
  )
  const { electron } = window
  if (!server || !electron || !found.tool.original) {
    return yield* Effect.fail(
      new Error(
        `${found.server.name} runs only in the desktop app where it was added.`
      )
    )
  }
  return yield* Effect.tryPromise({
    catch: toError,
    try: () =>
      electron.mcpServers.call({
        args:
          call.input && typeof call.input === 'object'
            ? Object.fromEntries(Object.entries(call.input))
            : {},
        name: found.tool.original ?? '',
        server,
      }),
  })
})

const run = Effect.fn(function* run(
  chat: AppChat,
  call: AppCall,
  approved: boolean
) {
  runningAppCallsStore.set((calls) => ({ ...calls, [call.toolCallId]: true }))
  const result = yield* Effect.exit(callTool(chat, call, approved)).pipe(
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
})

export const mcpToolRuns = {
  // WARN(contract): Only a tool its server marks read-only runs unasked; every other one waits for Run, even in Auto.
  answer: Effect.fn(function* answerCall(chat: AppChat, call: AppCall) {
    if (!call.toolName.startsWith(MCP_TOOL_PREFIX)) {
      return
    }
    const { getMcpTool } = yield* loadServers
    const found = yield* Effect.promise(() => getMcpTool(call.toolName))
    if (
      found?.tool.readOnly &&
      (yield* toolCallClaims.claimRead(chat.id, call))
    ) {
      yield* Effect.forkDetach(run(chat, call, false), {
        startImmediately: true,
      })
    }
  }),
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
      !(yield* toolCallClaims.claim(chat.id, call.toolCallId, call.toolName))
    ) {
      return
    }
    posthog.capture('ai_chat_app_tool_decided', { approved })
    if (!approved) {
      answer(chat, call.toolName, call.toolCallId, { errorText: DECLINED_APP })
      return
    }
    yield* run(chat, call, true)
  }),
}
