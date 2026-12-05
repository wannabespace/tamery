import { makeRpc } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { ProxySecret } from '../middleware'

export const ReportShare = makeRpc('ReportShare', {
  payload: { failing: Schema.Boolean, id: Uuid },
}).middleware(ProxySecret)
