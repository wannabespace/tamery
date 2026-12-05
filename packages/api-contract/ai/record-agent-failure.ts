import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RecordAgentFailure = makeRpc('RecordAgentFailure', {
  payload: {
    id: Uuid7,
    startedAt: Schema.Finite,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  },
}).middleware(Auth)
