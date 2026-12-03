import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const MoveConnection = Rpc.make('MoveConnection', {
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: { id: Uuid7, workspaceId: Uuid7 },
}).middleware(Auth)
