import { CurrentSession } from '@tamery/api-contract/context'
import { requirePermission } from '@tamery/api-contract/permissions'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { workspaceEvents } from '../publishers'
import { Workspaces } from '../workspaces'

export const createWorkspaceHandler = WorkspacesRpcs.toLayerHandler(
  'CreateWorkspace',
  Effect.gen(function* makeCreateWorkspace() {
    const events = yield* workspaceEvents
    const workspaces = yield* Workspaces
    return ({ name }) =>
      Effect.gen(function* create() {
        yield* requirePermission('workspace.create')
        const { user } = yield* CurrentSession
        const workspace = yield* workspaces.create(user.id, name)
        yield* events.publish(user.id, { type: 'insert', value: workspace })
        return workspace
      })
  })
)
