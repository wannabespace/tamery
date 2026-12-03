import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RecordAgentFailure = Rpc.make('RecordAgentFailure', {
  payload: {
    id: Uuid7,
    startedAt: Schema.Finite,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  },
}).middleware(Auth)
