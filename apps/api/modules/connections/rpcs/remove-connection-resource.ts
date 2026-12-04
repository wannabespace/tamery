import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveConnectionResource = Rpc.make('RemoveConnectionResource', {
  defect: RpcDefect,
  payload: { id: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
