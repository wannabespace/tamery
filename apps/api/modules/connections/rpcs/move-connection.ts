import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { UuidV7 } from './create-connection'

export const MoveConnection = Rpc.make('MoveConnection', {
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: { id: UuidV7, workspaceId: UuidV7 },
}).middleware(Auth)
