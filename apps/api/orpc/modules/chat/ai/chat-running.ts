import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { ChatSession } from '~/modules/chat/session'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

export const chatRunning = orpc
  .use(aiPermissionsMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* chatRunningHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const chatSession = yield* ChatSession
    if (!(yield* chatSession.owned(input.chatId, context.user.id))) {
      return false
    }
    const chatStream = yield* ChatStream
    return yield* chatStream.isRunning(input.chatId)
  })
