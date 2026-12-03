import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { ProxySecret } from '../../../rpc/middleware'

export const Uuid = Schema.String.check(Schema.isUUID())

export const ReportShare = Rpc.make('ReportShare', {
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
