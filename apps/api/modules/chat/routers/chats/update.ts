import { compactAt } from '@tamery/ai/models'
import { chats } from '@tamery/db/schema'
import { BadRequest } from '@tamery/shared/errors/http'
import { and, eq } from 'drizzle-orm/sql'
import { Effect, Schema } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { chatsPublisher } from '../../publishers'
import type { ChatsUpdatePayload } from '../../rpcs'

const isCompactAt = Schema.is(Schema.NullOr(compactAt))

export const update = Effect.fn('chats.update')(function* update(
  input: typeof ChatsUpdatePayload.Type
) {
  const { user } = yield* CurrentSession
  yield* requirePermission('ai.chat.use')
  if (input.compactAt !== undefined && !isCompactAt(input.compactAt)) {
    return yield* new BadRequest()
  }
  const { id, ...changes } = input
  const db = yield* Db

  const [chat] = yield* db
    .update(chats)
    .set(changes)
    .where(and(eq(chats.id, id), eq(chats.userId, user.id)))
    .returning()

  if (!chat) {
    return
  }

  const events = yield* chatsPublisher
  events.publish(user.id, { type: 'update', value: chat })
})
