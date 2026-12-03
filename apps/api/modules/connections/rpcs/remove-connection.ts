import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveConnection = Rpc.make('RemoveConnection', {
  error: NotWorkspaceEditor,
  payload: { id: Uuid7 },
}).middleware(Auth)
