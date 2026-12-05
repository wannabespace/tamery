import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Workspace } from '@tamery/api-contract/workspaces/schemas'
import { workspaces as workspacesTable } from '@tamery/db/schema'
import { Effect } from 'effect'

import { createSync, idIn } from '~/rpc/sync'

import { Workspaces } from '../workspaces'

export const syncWorkspacesHandler = WorkspacesRpcs.toLayerHandler(
  'SyncWorkspaces',
  Effect.gen(function* makeSyncWorkspaces() {
    const workspaces = yield* Workspaces
    return createSync(Workspace, (_db, userId) => ({
      rows: (ids) => workspaces.rows(userId, idIn(workspacesTable.id, ids)),
      versions: workspaces.versions(userId),
    }))
  })
)
