import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ServerId } from './connect-mcp-server'

export const SetMcpServerEnabled = Rpc.make('SetMcpServerEnabled', {
  payload: { enabled: Schema.Boolean, id: ServerId },
}).middleware(Auth)
