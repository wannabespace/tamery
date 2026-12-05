import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RemoveConnectionMachine = Rpc.make('RemoveConnectionMachine', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
}).middleware(Auth)
