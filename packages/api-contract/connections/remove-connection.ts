import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveConnection = makeRpc('RemoveConnection', {
  error: NotWorkspaceEditor,
  payload: { id: Uuid7 },
}).middleware(Auth)
