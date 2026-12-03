import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import { membershipChanges } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const acceptWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'AcceptWorkspaceInvitation',
  Effect.gen(function* makeAcceptWorkspaceInvitation() {
    const changeMembership = yield* membershipChanges
    return (input) =>
      Effect.gen(function* acceptInvitation() {
        const { headers } = yield* RequestInfo
        const { user } = yield* CurrentSession
        const accepted = yield* changeMembership(
          () => auth.api.acceptInvitation({ body: input, headers }),
          (joined) => [user.id, joined.member.organizationId]
        )
        return { workspaceId: accepted.member.organizationId }
      })
  })
)
