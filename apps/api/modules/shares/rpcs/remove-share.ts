import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'

export const RemoveShare = Rpc.make('RemoveShare', {
  defect: RpcDefect,
  payload: { id: Uuid },
}).middleware(Auth)
