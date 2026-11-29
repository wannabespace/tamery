import { ChatStream } from '@tamery/ai/features'
import { Effect, Schema } from 'effect'

import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'

export const abortStream = orpc
  .use(aiPermissionsMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* abortStreamHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const owned = yield* db.use((query) =>
      query.query.chats.findFirst({
        columns: { id: true },
        where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
      })
    )

    if (!owned) {
      return
    }

    const persist = yield* ChatPersist
    const chatStream = yield* ChatStream
    yield* Effect.all(
      [
        chatStream.stop(input.chatId),
        persist.markStopped({
          chatId: input.chatId,
          userId: context.user.id,
        }),
      ],
      { concurrency: 'unbounded' }
    )
  })
