import { CurrentSession } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Forbidden } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { memberEvents } from '../membership'
import { Workspaces } from '../workspaces'

export const renameWorkspaceHandler = WorkspacesRpcs.toLayerHandler(
  'RenameWorkspace',
  Effect.gen(function* makeRenameWorkspace() {
    const notify = yield* memberEvents
    const workspaces = yield* Workspaces
    return ({ name, workspaceId }) =>
      Effect.gen(function* rename() {
        const { user } = yield* CurrentSession
        if (!(yield* workspaces.rename(user.id, workspaceId, name))) {
          return yield* new Forbidden({
            message: 'Only owners and admins can rename this workspace.',
          })
        }
        yield* notify.members(workspaceId)
      }).pipe(Db.orDie)
  })
)
