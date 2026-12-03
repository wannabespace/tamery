import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { ProxySecret } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'

export const ReportShare = Rpc.make('ReportShare', {
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
