import {
  BadRequest,
  Conflict,
  Forbidden,
  InternalError,
  NotFound,
  Unauthorized,
} from '@tamery/shared/errors/http'
import { isAPIError } from 'better-auth/api'
import { Effect } from 'effect'

import type { auth } from '~/auth/auth'

type AuthErrorCode = keyof typeof auth.$ERROR_CODES

// WARN(contract): Not BadRequest: the API alerts on every 400.
const CONFLICT_CODES: ReadonlySet<string> = new Set([
  'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
  'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION',
] satisfies AuthErrorCode[])

const WORKSPACE_ERROR_MESSAGES: Partial<Record<string, string>> = {
  INVITATION_LIMIT_REACHED: 'This workspace has too many open invitations.',
  INVITATION_NOT_FOUND:
    'This invitation is no longer open. Ask for a new one if you still need access.',
  INVITER_IS_NO_LONGER_A_MEMBER_OF_THE_ORGANIZATION:
    'The person who invited you has left the workspace. Ask for a new invitation.',
  MEMBER_NOT_FOUND: 'They are no longer a member of this workspace.',
  ORGANIZATION_MEMBERSHIP_LIMIT_REACHED: 'This workspace is full.',
  ORGANIZATION_NOT_FOUND: 'Workspace not found',
  USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION:
    'They are already a member of this workspace.',
  USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION:
    'They are already invited to this workspace.',
  YOU_ARE_NOT_A_MEMBER_OF_THIS_ORGANIZATION:
    'You are not a member of this workspace.',
  YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION:
    'Only admins and owners can cancel invitations.',
  YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER:
    'Only admins and owners can remove members, and only owners can remove an owner.',
  YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE:
    'Only owners can invite with this role.',
  YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION:
    'Only admins and owners can invite people.',
  YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER:
    'Only admins and owners can change roles, and only owners can change an owner’s role or make someone an owner.',
  YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION:
    'This invitation was sent to another email. Sign in with that one to answer it.',
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER:
    'Make another member an owner first: a workspace always keeps one.',
  YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER:
    'Make another member an owner first: a workspace always keeps one.',
} satisfies Partial<Record<AuthErrorCode, string>>

export type AuthApiError =
  | BadRequest
  | Conflict
  | Forbidden
  | InternalError
  | NotFound
  | Unauthorized

const toAuthApiError = (error: unknown): AuthApiError => {
  if (!isAPIError(error)) {
    throw error
  }
  const code = error.body?.code ?? ''
  const message = WORKSPACE_ERROR_MESSAGES[code] ?? error.message
  if (CONFLICT_CODES.has(code)) {
    return new Conflict({ message })
  }
  switch (error.statusCode) {
    case 400: {
      return new BadRequest({ message })
    }
    case 401: {
      return new Unauthorized({ message })
    }
    case 403: {
      return new Forbidden({ message })
    }
    case 404: {
      return new NotFound({ message })
    }
    default: {
      return new InternalError({ message })
    }
  }
}

export const authApi = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ catch: toAuthApiError, try: run })
