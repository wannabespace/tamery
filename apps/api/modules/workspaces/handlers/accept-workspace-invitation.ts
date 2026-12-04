import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import { memberEvents, membershipChanges } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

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
      })
  })
)
