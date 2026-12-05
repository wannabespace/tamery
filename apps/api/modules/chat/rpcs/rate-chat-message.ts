import { NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'

export const RateChatMessage = Rpc.make('RateChatMessage', {
  defect: RpcDefect,
  error: NotFound,
  payload: {
    id: Uuid7,
    rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
  },
}).middleware(AiPermissions)
