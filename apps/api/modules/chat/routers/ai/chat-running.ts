import { ChatStream } from '@tamery/ai/features'
import { Schema } from 'effect'

import { inMemberWorkspace } from '~/modules/workspaces'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

export const chatRunning = orpc
  .use(aiPermissionsMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* chatRunningHandler({ context, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const owned = yield* db.use((query) =>
      query.query.chats.findFirst({
        columns: { id: true },
        where: {
          connectionResource: {
            connection: { RAW: inMemberWorkspace(context.user.id) },
          },
          id: { eq: input.chatId },
          userId: { eq: context.user.id },
        },
      })
    )
    if (!owned) {
      return false
    }
    const chatStream = yield* ChatStream
    return yield* chatStream.isRunning(input.chatId)
  })
