import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const SetMcpServerEnabled = Rpc.make('SetMcpServerEnabled', {
  defect: RpcDefect,
  payload: { enabled: Schema.Boolean, id: Uuid7 },
}).middleware(Auth)
