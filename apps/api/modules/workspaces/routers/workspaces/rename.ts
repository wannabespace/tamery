import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Forbidden } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { WorkspacesRenamePayload } from '../../rpcs'
import { Workspaces } from '../../workspaces'
import { publisher } from './events'

export const rename = Effect.fn('workspaces.rename')(function* rename(
  input: typeof WorkspacesRenamePayload.Type
) {
  const { user } = yield* CurrentSession
  const workspaces = yield* Workspaces
  const events = yield* publisher

  if (!(yield* workspaces.rename(user.id, input.workspaceId, input.name))) {
    return yield* new Forbidden({
      message: 'Only owners and admins can rename this workspace.',
    })
  }

  const inWorkspace = eq(workspacesTable.id, input.workspaceId)
  const userIds = yield* workspaces.memberIds(input.workspaceId)
  yield* Effect.all(
    userIds.map((userId) =>
      workspaces
        .rows(userId, inWorkspace)
        .pipe(
          Effect.andThen(([row]) =>
            row
              ? workspaces.publishToUsers(
                  events,
                  [userId],
                  [{ type: 'update', value: row }]
                )
              : Effect.void
          )
        )
    ),
    { concurrency: 'unbounded' }
  )
})
