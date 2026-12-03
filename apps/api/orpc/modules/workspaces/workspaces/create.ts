import { Schema } from 'effect'

import { Workspaces } from '~/modules/workspaces/workspaces'
import { orpc, permissionsMiddleware } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'

import { publisher } from './events'

export const create = orpc
  .use(permissionsMiddleware)
  .input(Schema.Struct({ name: Schema.NonEmptyString }))
  .effect(function* createHandler({ context, input }) {
    yield* requirePermission('workspace.create')
    const workspaces = yield* Workspaces
    const workspace = yield* workspaces.create(context.user.id, input.name)

    const events = yield* publisher
    events.publish(context.user.id, {
      type: 'insert',
      value: workspace,
    })

    return workspace
  })
