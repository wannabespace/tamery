import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'

export const ListOnlineAgents = makeRpc('ListOnlineAgents', {
  success: Schema.Array(Uuid7),
}).middleware(AiPermissions)
