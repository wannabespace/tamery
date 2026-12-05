import { NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'

export const RateChatMessage = makeRpc('RateChatMessage', {
  error: NotFound,
  payload: {
    id: Uuid7,
    rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
  },
}).middleware(AiPermissions)
