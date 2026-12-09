import { Option, Schema } from 'effect'
import { z } from 'zod'

const WorkspaceMetadata = Schema.Struct({
  default: Schema.optional(Schema.Boolean),
})

const decodeWorkspaceMetadata = Schema.decodeUnknownOption(
  Schema.fromJsonString(WorkspaceMetadata)
)

export const serializeWorkspaceMetadata = (
  metadata: typeof WorkspaceMetadata.Type
) => JSON.stringify(metadata)

export const isDefaultWorkspaceMetadata = (metadata: string | null) =>
  Option.exists(
    decodeWorkspaceMetadata(metadata),
    (parsed) => parsed.default === true
  )

export const resolveActiveWorkspace = <
  T extends { id: string; metadata: string | null },
>(
  workspaces: readonly T[],
  activeId: string | null
) =>
  workspaces.find((workspace) => workspace.id === activeId) ??
  workspaces.find((workspace) =>
    isDefaultWorkspaceMetadata(workspace.metadata)
  ) ??
  workspaces.at(0) ??
  null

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
