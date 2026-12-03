import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { ProxySecret } from './resolve-connection-string'

export const Uuid = Schema.String.check(Schema.isUUID())

export const ReportShare = Rpc.make('ReportShare', {
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
