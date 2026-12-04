import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveConnection = Rpc.make('RemoveConnection', {
  defect: RpcDefect,
  error: NotWorkspaceEditor,
  payload: { id: Uuid7 },
}).middleware(Auth)
