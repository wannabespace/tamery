import { CurrentSession } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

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
      }).pipe(Db.orDie)
  })
)
