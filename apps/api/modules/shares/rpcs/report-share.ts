import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { ProxySecret } from '../../../rpc/middleware'

export const ReportShare = Rpc.make('ReportShare', {
  defect: RpcDefect,
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
