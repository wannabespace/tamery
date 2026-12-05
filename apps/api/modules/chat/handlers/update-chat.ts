import { compactAt } from '@tamery/ai/models'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { requirePermission } from '@tamery/api-contract/permissions'
import { chats } from '@tamery/db/schema'
import { BadRequest } from '@tamery/shared/errors/http'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { Db } from '~/platform/db'

import { chatsChannel } from '../publishers'

const isCompactAt = Schema.is(Schema.NullOr(compactAt))

export const updateChatHandler = ChatRpcs.toLayerHandler(
  'UpdateChat',
  Effect.gen(function* makeUpdateChat() {
    const chatEvents = yield* chatsChannel
    const db = yield* Db
    return ({ id, ...changes }) =>
      Effect.gen(function* updateChat() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        if (
          changes.compactAt !== undefined &&
          !isCompactAt(changes.compactAt)
        ) {
          return yield* new BadRequest()
        }
        const [chat] = yield* db
          .update(chats)
          .set(changes)
          .where(and(eq(chats.id, id), eq(chats.userId, user.id)))
          .returning()
        if (chat) {
          yield* chatEvents.publish(user.id, { type: 'update', value: chat })
        }
      })
  })
)
