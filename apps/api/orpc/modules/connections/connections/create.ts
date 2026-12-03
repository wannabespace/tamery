import { connectionsInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'
import { z } from 'zod'

import { Connections } from '~/modules/connections/connections'
import { authMiddleware, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(
    connectionsInsertSchema
      .omit({ updatedAt: true, userId: true, workspaceId: true })
      .extend({ id: z.uuidv7(), workspaceId: z.string().nullable().optional() })
  )
  .errors({ FORBIDDEN: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(Connections, (connections) =>
      connections.create(context.user.id, input)
    )
  })
