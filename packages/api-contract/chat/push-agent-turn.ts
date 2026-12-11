import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { AgentTurnPush } from './schemas'

export const PushAgentTurn = makeRpc('PushAgentTurn', {
  payload: { ...AgentTurnPush.fields, turnId: Uuid7 },
}).middleware(Auth)
