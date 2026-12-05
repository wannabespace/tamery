import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const MoveConnection = Rpc.make('MoveConnection', {
  defect: RpcDefect,
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: { id: Uuid7, workspaceId: Uuid7 },
}).middleware(Auth)
