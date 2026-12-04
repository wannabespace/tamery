import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveAiProvider = Rpc.make('RemoveAiProvider', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
}).middleware(Auth)
