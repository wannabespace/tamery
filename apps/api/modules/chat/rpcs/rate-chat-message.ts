import { NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RateChatMessage = Rpc.make('RateChatMessage', {
  error: NotFound,
  payload: {
    id: Uuid7,
    rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
  },
}).middleware(AiPermissions)
