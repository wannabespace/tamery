import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const Uuid7 = Schema.String.check(Schema.isUUID(7))

export const RemoveChat = Rpc.make('RemoveChat', {
  payload: { id: Uuid7 },
}).middleware(Auth)
