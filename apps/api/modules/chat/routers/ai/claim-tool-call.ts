import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

import { ChatSession } from '../../session'

export const claimToolCall = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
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
    const owned = yield* chatSession.owned(input.chatId, context.user.id)
    const chatStream = yield* ChatStream
    return !!owned && (yield* chatStream.claimToolCall(input))
  })
