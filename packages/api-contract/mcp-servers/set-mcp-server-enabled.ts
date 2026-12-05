import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const SetMcpServerEnabled = makeRpc('SetMcpServerEnabled', {
  payload: { enabled: Schema.Boolean, id: Uuid7 },
}).middleware(Auth)
