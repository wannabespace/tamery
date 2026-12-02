import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

const USER_ANSWERED_TOOLS = new Set(['ask_user', 'execute'])

export const claimToolCall = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      byUser: Schema.Boolean,
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(
        Schema.isMinLength(1),
        Schema.isMaxLength(200)
      ),
      toolName: Schema.String.check(Schema.isMinLength(1)),
      windowId: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .effect(function* claimToolCallHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const chatSession = yield* ChatSession
    if (!(yield* chatSession.owned(input.chatId, context.user.id))) {
      return false
    }
    const persist = yield* ChatPersist
    const stopped =
      USER_ANSWERED_TOOLS.has(input.toolName) &&
      (yield* persist.isStopped(input.chatId))
    // WARN(race): A window in Auto may not have heard of Stop yet, so after it only the user's Run or answer takes a change or a question, and resumes the turn.
    if (stopped && !input.byUser) {
      return false
    }
    const chatStream = yield* ChatStream
    return yield* chatStream.claimToolCall({ ...input, resumes: stopped })
  })
