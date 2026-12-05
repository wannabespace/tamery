import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RemoveShare = Rpc.make('RemoveShare', {
  defect: RpcDefect,
  payload: { id: Uuid },
}).middleware(Auth)
