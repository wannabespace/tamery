import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { idIn, syncDiff } from '~/orpc/lib/sync'

import { Workspaces } from '../../workspaces'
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
    const { updatedItems, newItems, missingIds } = yield* Effect.promise(() =>
      syncDiff({
        input,
        queries: {
          rows: (ids) =>
            Effect.runPromise(
              workspaces.rows(userId, idIn(workspacesTable.id, ids))
            ),
          versions: () => Effect.runPromise(workspaces.versions(userId)),
        },
      })
    )
    const syncResult: typeof output.infer = []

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
