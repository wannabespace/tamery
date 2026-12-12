import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'

import { membershipChanges } from '../membership'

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
      ).pipe(Db.orDie)
  })
)
