import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { ProxySecret } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'

export const ReportShare = Rpc.make('ReportShare', {
  defect: RpcDefect,
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
