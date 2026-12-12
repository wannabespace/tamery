import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'

import { membershipChanges } from '../membership'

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
      ).pipe(Db.orDie)
  })
)
