import { MissingPermission } from '@tamery/shared/errors/permissions'
import { WORKSPACE_ROLES } from '@tamery/shared/workspace'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'

export const WorkspaceRole = Schema.Literals(WORKSPACE_ROLES)

export const Workspace = Schema.Struct({
  createdAt: Schema.Date,
  id: Schema.String,
  logo: Schema.NullOr(Schema.String),
  metadata: Schema.NullOr(Schema.String),
  name: Schema.String,
  role: WorkspaceRole,
  slug: Schema.String,
  updatedAt: Schema.Date,
})

export const CreateWorkspace = Rpc.make('CreateWorkspace', {
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
