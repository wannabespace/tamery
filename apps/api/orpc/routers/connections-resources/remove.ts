import { db } from '@tamery/db'
import { connectionsResources } from '@tamery/db/schema'
import { type } from 'arktype'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Workspaces } from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { runtime } from '~/runtime'

import { publisher } from './events'

export const remove = orpc
  .use(authMiddleware)
  .input(type({ id: 'string.uuid.v7' }))
  .handler(async ({ context, input: { id } }) => {
    const workspaceId = await runtime.runPromise(
      Effect.andThen(Workspaces, (workspaces) =>
        workspaces.getEditableResourceWorkspaceId(context.user.id, id)
      )
    )

    if (!workspaceId) {
      return
    }

    await db.delete(connectionsResources).where(eq(connectionsResources.id, id))

    await runtime.runPromise(
      Effect.andThen(Workspaces, (workspaces) =>
        workspaces.publish(publisher, workspaceId, { key: id, type: 'delete' })
      )
    )
  })
