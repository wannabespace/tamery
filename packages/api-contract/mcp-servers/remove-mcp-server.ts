import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveMcpServer = makeRpc('RemoveMcpServer', {
  payload: { id: Uuid7 },
}).middleware(Auth)
