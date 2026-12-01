import { chats } from '@tamery/db/schema'
import { Effect, Schema } from 'effect'

import { inMemberWorkspace } from '~/modules/workspaces'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

export const chatAgent = Schema.Struct({
  id: Schema.String.check(Schema.isUUID()),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
})

export const create = orpc
  .use(aiPermissionsMiddleware)
  .input(
    Schema.Struct({
      agent: Schema.optional(chatAgent),
      connectionResourceId: Schema.String.check(Schema.isUUID(7)),
      id: Schema.String.check(Schema.isUUID(7)),
    })
  )
  .errors({
    NOT_FOUND: { message: 'Chat not found' },
  })
  .effect(function* createHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const resource = yield* db.query.connectionsResources.findFirst({
      columns: { id: true },
      where: {
        connection: { RAW: inMemberWorkspace(context.user.id) },
        id: { eq: input.connectionResourceId },
      },
    })
    if (!resource) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const [inserted] = yield* db
      .insert(chats)
      .values({
        ...input,
        userId: context.user.id,
      })
      .onConflictDoNothing()
      .returning()

    if (!inserted) {
      const existing = yield* db.query.chats.findFirst({
        columns: { id: true },
        where: { id: { eq: input.id }, userId: { eq: context.user.id } },
      })
      if (!existing) {
        return yield* Effect.fail(errors.NOT_FOUND())
      }
      return
    }

    const events = yield* chatsPublisher
    events.publish(context.user.id, {
      type: 'insert',
      value: inserted,
    })
  })
