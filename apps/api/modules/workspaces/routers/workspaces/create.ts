import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import type { WorkspacesCreatePayload } from '../../rpcs'
import { Workspaces } from '../../workspaces'
import { publisher } from './events'

export const create = Effect.fn('workspaces.create')(function* create(
  input: typeof WorkspacesCreatePayload.Type
) {
  yield* requirePermission('workspace.create')
  const { user } = yield* CurrentSession
  const workspaces = yield* Workspaces
  const workspace = yield* workspaces.create(user.id, input.name)

  const events = yield* publisher
  events.publish(user.id, {
    type: 'insert',
    value: workspace,
  })

  return workspace
})
