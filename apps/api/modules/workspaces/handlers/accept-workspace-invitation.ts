import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'

import { memberEvents, membershipChanges } from '../membership'

export const acceptWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'AcceptWorkspaceInvitation',
  Effect.gen(function* makeAcceptWorkspaceInvitation() {
    const changeMembership = yield* membershipChanges
    const notify = yield* memberEvents
    return (input) =>
      Effect.gen(function* acceptInvitation() {
        const { headers } = yield* RequestInfo
        const { user } = yield* CurrentSession
        const accepted = yield* changeMembership(
          () => auth.api.acceptInvitation({ body: input, headers }),
          (joined) => [user.id, joined.member.organizationId]
        )
        yield* notify.invitation(user.email, input.invitationId)
        return { workspaceId: accepted.member.organizationId }
      }).pipe(Db.orDie)
  })
)
