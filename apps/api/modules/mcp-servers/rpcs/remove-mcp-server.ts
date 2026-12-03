import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ServerId } from './connect-mcp-server'

export const RemoveMcpServer = Rpc.make('RemoveMcpServer', {
  payload: { id: ServerId },
}).middleware(Auth)
