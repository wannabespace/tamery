import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveChat = Rpc.make('RemoveChat', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
}).middleware(Auth)
