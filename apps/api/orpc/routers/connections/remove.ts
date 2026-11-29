import { db } from '@tamery/db'
import { connections } from '@tamery/db/schema'
import { type } from 'arktype'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import {
  inEditableWorkspace,
  inMemberWorkspace,
  Workspaces,
} from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { runtime } from '~/runtime'

import { publisher } from './events'

export const remove = orpc
  .use(authMiddleware)
  .input(type({ id: 'string.uuid.v7' }))
  .errors({
    FORBIDDEN: { message: 'Only editors can remove connections.' },
  })
  .handler(async ({ context, errors, input: { id } }) => {
    const where = eq(connections.id, id)

    const [removed] = await db
      .delete(connections)
      .where(and(where, inEditableWorkspace(context.user.id)(connections)))
      .returning({ workspaceId: connections.workspaceId })

    if (removed) {
      await runtime.runPromise(
        Effect.andThen(Workspaces, (workspaces) =>
          workspaces.publish(publisher, removed.workspaceId, {
            key: id,
            type: 'delete',
          })
        )
      )
      return
    }

    if (
      await db.$count(
        connections,
        and(where, inMemberWorkspace(context.user.id)(connections))
      )
    ) {
      throw errors.FORBIDDEN()
    }

    publisher.publish(context.user.id, { key: id, type: 'delete' })
  })
