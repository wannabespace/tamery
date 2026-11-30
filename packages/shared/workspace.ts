import { Result } from 'effect'
import { z } from 'zod'

const workspaceMetadataSchema = z.object({ default: z.boolean().optional() })

type WorkspaceMetadata = z.infer<typeof workspaceMetadataSchema>

const parseWorkspaceMetadata = (metadata: string | null): WorkspaceMetadata => {
  if (!metadata) {
    return {}
  }

  const parsed = workspaceMetadataSchema.safeParse(
    Result.try(() => JSON.parse(metadata)).pipe(Result.getOrNull)
  )

  return parsed.success ? parsed.data : {}
}

export const serializeWorkspaceMetadata = (metadata: WorkspaceMetadata) =>
  JSON.stringify(metadata)

export const isDefaultWorkspaceMetadata = (metadata: string | null) =>
  parseWorkspaceMetadata(metadata).default === true

export const INVITABLE_ROLES = ['admin', 'editor', 'viewer'] as const

export const invitableRole = z.enum(INVITABLE_ROLES)

export type InvitableRole = z.infer<typeof invitableRole>

export const WORKSPACE_ROLES = ['owner', ...INVITABLE_ROLES] as const

export const workspaceRole = z.enum(WORKSPACE_ROLES)

export type WorkspaceRole = z.infer<typeof workspaceRole>

export const EDITOR_ROLES: readonly WorkspaceRole[] = [
  'owner',
  'admin',
  'editor',
]

export const MEMBER_MANAGER_ROLES: readonly WorkspaceRole[] = ['owner', 'admin']

const INVITATION_ROLE_DESCRIPTIONS: Record<InvitableRole, string> = {
  admin:
    'as an admin. You will be able to open, add and edit its connections, and invite and manage its members.',
  editor:
    'as an editor. You will be able to open, add and edit its connections.',
  viewer:
    'as a viewer. You will be able to open and query its connections, but not change them.',
}

export const describeInvitation = ({
  inviterName,
  role,
}: {
  inviterName: string | null
  role: InvitableRole
}) =>
  `${inviterName ?? 'A member'} invited you ${INVITATION_ROLE_DESCRIPTIONS[role]}`
