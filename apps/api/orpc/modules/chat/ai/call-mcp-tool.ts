import { ChatStream } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { isLeadTurn, isMcpToolPart } from '@tamery/ai/message'
import { Effect, Schedule, Schema } from 'effect'

import { ChatPersist } from '~/modules/chat/persist'
import { McpServers } from '~/modules/mcp-servers'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'

const STORED_CALL_TRIES = 40
const STORED_CALL_POLL = '250 millis'

// WARN(security): Only a call Tamery's own model made in the latest answer, never an agent's part the window saved or an older turn's call.
const findPendingCall = (messages: AppUIMessage[], toolCallId: string) => {
  const answer = messages.at(-1)
  if (answer?.role !== 'assistant' || !isLeadTurn({ messages })) {
    return null
  }
  return (
    answer.parts
      .filter(isMcpToolPart)
      .find(
        (part) =>
          part.toolCallId === toolCallId && part.state === 'input-available'
      ) ?? null
  )
}

export const callMcpTool = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(Schema.isMaxLength(200)),
    })
  )
  .errors({
    CONFLICT: {
      message: 'This tool call already ran, here or in another window.',
    },
    NOT_FOUND: {
      message:
        'This tool is no longer available. Check the app in Settings → AI.',
    },
  })
  .effect(function* callMcpToolHandler({ context, errors, input }) {
    const db = yield* Db
    const chat = yield* db.query.chats.findFirst({
      columns: { parentChatId: true },
      where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
    })
    if (!chat || chat.parentChatId) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    const persist = yield* ChatPersist
    const chatStream = yield* ChatStream
    // WARN(race): The window can press Run before the server stores the answer that made the call, so wait for it while the turn runs.
    const call = yield* persist
      .loadMessages({ chatId: input.chatId, userId: context.user.id })
      .pipe(
        Effect.map((messages) => findPendingCall(messages, input.toolCallId)),
        Effect.filterOrFail(
          (found) => found !== null,
          () => errors.NOT_FOUND()
        ),
        Effect.retry({
          schedule: Schedule.spaced(STORED_CALL_POLL),
          times: STORED_CALL_TRIES,
          while: () => chatStream.isRunning(input.chatId),
        })
      )
    const mcpServers = yield* McpServers
    const called = yield* mcpServers.call(context.user.id, {
      args: call.input,
      chatId: input.chatId,
      toolCallId: input.toolCallId,
      toolName: call.toolName,
    })
    if (called.kind === 'missing') {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    if (called.kind === 'claimed') {
      return yield* Effect.fail(errors.CONFLICT())
    }
    return called.result
  })
