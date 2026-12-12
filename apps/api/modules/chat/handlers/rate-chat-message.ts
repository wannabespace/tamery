import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { chats, chatsMessages } from '@tamery/db/schema'
import { NotFound } from '@tamery/shared/errors/http'
import { and, eq, inArray } from 'drizzle-orm'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../persist'

export const rateChatMessageHandler = ChatRpcs.toLayerHandler(
  'RateChatMessage',
  Effect.gen(function* makeRateChatMessage() {
    const db = yield* Db
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* rateChatMessage() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        const updated = yield* persist.patchMetadata({
          patch: { rating: input.rating ?? undefined },
          userId: user.id,
          where: and(
            eq(chatsMessages.id, input.id),
            inArray(
              chatsMessages.chatId,
              db
                .select({ id: chats.id })
                .from(chats)
                .where(eq(chats.userId, user.id))
            )
          ),
        })
        if (!updated) {
          return yield* new NotFound({ message: 'Chat message not found' })
        }
      }).pipe(Db.orDie)
  })
)
