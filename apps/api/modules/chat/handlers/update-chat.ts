import { compactAt } from '@tamery/ai/models'
import { chats } from '@tamery/db/schema'
import { BadRequest } from '@tamery/shared/errors/http'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { chatsChannel } from '../publishers'
import { ChatRpcs } from '../rpcs'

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
