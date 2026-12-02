import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

export const abortStream = orpc
  .use(aiPermissionsMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* abortStreamHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const chatSession = yield* ChatSession
    if (!(yield* chatSession.owned(input.chatId, context.user.id))) {
      return
    }

    const persist = yield* ChatPersist
    const chatStream = yield* ChatStream
    // WARN(race): Flag first: the stopped answer's `onFinish` reads the flag to skip its paid suggestion.
    yield* persist.markStopped({
      chatId: input.chatId,
      userId: context.user.id,
    })
    yield* chatStream.stop(input.chatId)
  })
