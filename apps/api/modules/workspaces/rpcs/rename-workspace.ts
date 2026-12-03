import { Forbidden } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { WorkspaceId } from './invite-workspace-member'

export const RenameWorkspace = Rpc.make('RenameWorkspace', {
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
