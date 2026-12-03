import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { RequestInfo } from '~/rpc/context'

import { membershipChanges } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const updateWorkspaceMemberRoleHandler = WorkspacesRpcs.toLayerHandler(
  'UpdateWorkspaceMemberRole',
  Effect.gen(function* makeUpdateWorkspaceMemberRole() {
    const changeMembership = yield* membershipChanges
    return ({ memberId, role, workspaceId }) =>
      Effect.andThen(RequestInfo, ({ headers }) =>
        Effect.asVoid(
          changeMembership(
            () =>
              auth.api.updateMemberRole({
                body: { memberId, organizationId: workspaceId, role },
                headers,
              }),
            (member) => [member.userId, workspaceId]
          )
        )
      )
  })
)
