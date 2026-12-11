import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'

export const AnswerAgentAsk = makeRpc('AnswerAgentAsk', {
  payload: { approved: Schema.Boolean, id: Uuid7 },
}).middleware(AiPermissions)
