import { NotWorkspaceEditor } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RemoveConnection = Rpc.make('RemoveConnection', {
  defect: RpcDefect,
  error: NotWorkspaceEditor,
  payload: { id: Uuid7 },
}).middleware(Auth)
