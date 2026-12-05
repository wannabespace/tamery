import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'

export const RemoveConnectionResource = Rpc.make('RemoveConnectionResource', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
