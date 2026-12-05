import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const RecordAgentFailure = makeRpc('RecordAgentFailure', {
  payload: {
    id: Uuid7,
    startedAt: Schema.Finite,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  },
}).middleware(Auth)
