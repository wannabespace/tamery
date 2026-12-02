import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import { MCP_TOOL_PREFIX } from '@tamery/shared/mcp-servers'
import { Effect, Schema } from 'effect'

import { McpServers } from '~/modules/mcp-servers'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'

const STORED_CALL_WAIT_MS = 10_000
const STORED_CALL_POLL_MS = 250

const findPendingCall = (messages: AppUIMessage[], toolCallId: string) =>
  messages
    .flatMap(({ parts, role }) => (role === 'assistant' ? parts : []))
    .find(
      (part) =>
        part.type === 'dynamic-tool' &&
        part.toolCallId === toolCallId &&
        part.state === 'input-available' &&
        part.toolName.startsWith(MCP_TOOL_PREFIX)
    )

export const callMcpTool = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      approved: Schema.Boolean,
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(Schema.isMaxLength(200)),
    })
  )
  .errors({
    FORBIDDEN: {
      message: 'This tool changes something in its app and waits for Run.',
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
    // WARN(security): Run only the call the model made, as stored: the window only names it.
    const findStored = Effect.map(
      persist.loadMessages({ chatId: input.chatId, userId: context.user.id }),
      (messages) => {
        const asked = messages.findLast(({ role }) => role === 'user')
        const call = findPendingCall(messages, input.toolCallId)
        return call?.type === 'dynamic-tool' && !(asked && isRelayed(asked))
          ? call
          : null
      }
    )
    const deadline = Date.now() + STORED_CALL_WAIT_MS
    let call = yield* findStored
    while (!call && Date.now() <= deadline) {
      yield* Effect.sleep(STORED_CALL_POLL_MS)
      call = yield* findStored
    }
    if (!call) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    const mcpServers = yield* McpServers
    const called = yield* mcpServers.call(context.user.id, {
      approved: input.approved,
      args: call.input,
      toolName: call.toolName,
    })
    if (called.kind === 'missing') {
      return yield* Effect.fail(errors.NOT_FOUND())
    }
    if (called.kind === 'unapproved') {
      return yield* Effect.fail(errors.FORBIDDEN())
    }
    return called.result
  })
