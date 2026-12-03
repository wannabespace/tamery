import { ChatStream } from '@tamery/ai/features'
import { waitsForUser } from '@tamery/ai/message'
import { Schema } from 'effect'

import { ChatPersist } from '~/modules/chat/persist'
import { ChatSession } from '~/modules/chat/session'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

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
      waitsForUser(input.toolName) && (yield* persist.isStopped(input.chatId))
    // WARN(race): A window in Auto may not have heard of Stop yet, so after it only the user's Run or answer takes a change or a question, and resumes the turn.
    if (stopped && !input.byUser) {
      return false
    }
    const chatStream = yield* ChatStream
    return yield* chatStream.claimToolCall({ ...input, resumes: stopped })
  })
