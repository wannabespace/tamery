import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const MoveConnection = makeRpc('MoveConnection', {
  error: Schema.Union([ConnectionNotFound, NotWorkspaceEditor]),
  payload: { id: Uuid7, workspaceId: Uuid7 },
}).middleware(Auth)
