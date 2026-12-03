import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Workspace } from './create-workspace'

export const WorkspaceEvents = Rpc.make('WorkspaceEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Workspace), KeepAlive]),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
