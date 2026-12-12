import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'

import { membershipChanges } from '../membership'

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
      }).pipe(Db.orDie)
  })
)
