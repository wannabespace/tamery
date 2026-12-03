import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { UuidV7 } from './create-connection'

export const RemoveConnection = Rpc.make('RemoveConnection', {
  error: NotWorkspaceEditor,
  payload: { id: UuidV7 },
}).middleware(Auth)
