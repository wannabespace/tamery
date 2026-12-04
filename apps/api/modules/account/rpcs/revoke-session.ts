import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RevokeSession = Rpc.make('RevokeSession', {
  defect: RpcDefect,
  payload: { id: Schema.String },
}).middleware(Auth)
