import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Forbidden } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { workspaceEvents } from '../publishers'
import { WorkspacesRpcs } from '../rpcs'
import { Workspaces } from '../workspaces'

export const renameWorkspaceHandler = WorkspacesRpcs.toLayerHandler(
  'RenameWorkspace',
  Effect.gen(function* makeRenameWorkspace() {
    const events = yield* workspaceEvents
    const workspaces = yield* Workspaces
    return ({ name, workspaceId }) =>
      Effect.gen(function* rename() {
        const { user } = yield* CurrentSession
        if (!(yield* workspaces.rename(user.id, workspaceId, name))) {
          return yield* new Forbidden({
            message: 'Only owners and admins can rename this workspace.',
          })
        }
        const inWorkspace = eq(workspacesTable.id, workspaceId)
        const userIds = yield* workspaces.memberIds(workspaceId)
        yield* Effect.all(
          userIds.map((userId) =>
            workspaces
              .rows(userId, inWorkspace)
              .pipe(
                Effect.andThen(([row]) =>
                  row
                    ? events.publish(userId, { type: 'update', value: row })
                    : Effect.void
                )
              )
          ),
          { concurrency: 'unbounded' }
        )
      })
  })
)
