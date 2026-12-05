import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'

export const RemoveConnection = makeRpc('RemoveConnection', {
  error: NotWorkspaceEditor,
  payload: { id: Uuid7 },
}).middleware(Auth)
