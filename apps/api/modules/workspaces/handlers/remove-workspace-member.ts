import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { RequestInfo } from '~/rpc/context'

import { membershipChanges } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const removeWorkspaceMemberHandler = WorkspacesRpcs.toLayerHandler(
  'RemoveWorkspaceMember',
  Effect.gen(function* makeRemoveWorkspaceMember() {
    const changeMembership = yield* membershipChanges
    return ({ memberId, workspaceId }) =>
      Effect.andThen(RequestInfo, ({ headers }) =>
        Effect.asVoid(
          changeMembership(
            () =>
              auth.api.removeMember({
                body: {
                  memberIdOrEmail: memberId,
                  organizationId: workspaceId,
                },
                headers,
              }),
            (removed) => [removed.member.userId, workspaceId]
          )
        )
      )
  })
)
