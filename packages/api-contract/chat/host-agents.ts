import { MAX_AI_PROVIDERS } from '@tamery/shared/ai/provider'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { AgentHostCommand } from './schemas'

export const HostAgents = makeRpc('HostAgents', {
  payload: {
    agentIds: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
  stream: true,
  success: AgentHostCommand,
}).middleware(Auth)
