import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Schema } from 'effect'
import type { z } from 'zod'

import { Workspaces } from '~/modules/workspaces/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { idIn, syncDiff } from '~/orpc/lib/sync'

import { output as eventOutput } from './events'

const output = eventOutput.array()

export const sync = orpc
  .use(authMiddleware)
  .input(
    Schema.mutable(
      Schema.Array(
        Schema.Struct({
          id: Schema.String.check(Schema.isUUID(7)),
          updatedAt: Schema.Date,
        })
      )
    )
  )
  .output(output)
  .effect(function* syncHandler({ context, input }) {
    const workspaces = yield* Workspaces
    const userId = context.user.id
    const { updatedItems, newItems, missingIds } = yield* syncDiff({
      input,
      queries: {
        rows: (ids) => workspaces.rows(userId, idIn(workspacesTable.id, ids)),
        versions: workspaces.versions(userId),
      },
    })
    const syncResult: z.infer<typeof output> = []

    for (const item of updatedItems) {
      syncResult.push({ type: 'update', value: item })
    }

    for (const item of newItems) {
      syncResult.push({ type: 'insert', value: item })
    }

    for (const item of missingIds) {
      syncResult.push({ key: item, type: 'delete' })
    }

    return syncResult
  })
