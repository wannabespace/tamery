import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

export const claimToolCall = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(Schema.isMinLength(1)),
      toolName: Schema.String.check(Schema.isMinLength(1)),
      windowId: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .effect(function* claimToolCallHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const owned = yield* db.use((query) =>
      query.query.chats.findFirst({
        columns: { id: true },
        where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
      })
    )
    const chatStream = yield* ChatStream
    return !!owned && (yield* chatStream.claimToolCall(input))
  })
