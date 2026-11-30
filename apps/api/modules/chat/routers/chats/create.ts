import { chats, chatsInsertSchema } from '@tamery/db/schema'
import { type } from 'arktype'
import { Effect } from 'effect'

import { inMemberWorkspace } from '~/modules/workspaces'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { chatsPublisher } from '../../publishers'

export const chatAgent = type({ id: 'string.uuid', name: '0 < string <= 200' })

export const create = orpc
  .use(aiPermissionsMiddleware)
  .input(
    chatsInsertSchema
      .pick('connectionResourceId', 'id', 'pinnedAt')
      .merge(type({ 'agent?': chatAgent }))
  )
  .errors({
    NOT_FOUND: { message: 'Chat not found' },
  })
  .effect(function* createHandler({ context, errors, input }) {
    yield* requirePermission('ai.chat.use')
    const db = yield* Db
    const resource = yield* db.use((query) =>
      query.query.connectionsResources.findFirst({
        columns: { id: true },
        where: {
          connection: { RAW: inMemberWorkspace(context.user.id) },
          id: { eq: input.connectionResourceId },
        },
      })
    )
    if (!resource) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const [inserted] = yield* db.use((query) =>
      query
        .insert(chats)
        .values({
          ...input,
          userId: context.user.id,
        })
        .onConflictDoNothing()
        .returning()
    )

    if (!inserted) {
      const { id } = input
      const existing = id
        ? yield* db.use((query) =>
            query.query.chats.findFirst({
              columns: { id: true },
              where: { id: { eq: id }, userId: { eq: context.user.id } },
            })
          )
        : undefined
      if (!existing) {
        return yield* Effect.fail(errors.NOT_FOUND())
      }
      return
    }

    chatsPublisher.publish(context.user.id, {
      type: 'insert',
      value: inserted,
    })
  })
