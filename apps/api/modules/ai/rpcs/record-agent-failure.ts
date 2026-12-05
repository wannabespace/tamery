import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RecordAgentFailure = Rpc.make('RecordAgentFailure', {
  defect: RpcDefect,
  payload: {
    id: Uuid7,
    startedAt: Schema.Finite,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  },
}).middleware(Auth)
