import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import { membershipChanges } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const leaveWorkspaceHandler = WorkspacesRpcs.toLayerHandler(
  'LeaveWorkspace',
  Effect.gen(function* makeLeaveWorkspace() {
    const changeMembership = yield* membershipChanges
    return ({ workspaceId }) =>
      Effect.gen(function* leave() {
        const { headers } = yield* RequestInfo
        const { user } = yield* CurrentSession
        yield* changeMembership(
          () =>
            auth.api.leaveOrganization({
              body: { organizationId: workspaceId },
              headers,
            }),
          () => [user.id, workspaceId]
        )
      })
  })
)
