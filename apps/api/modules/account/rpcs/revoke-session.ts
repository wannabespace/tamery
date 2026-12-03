import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RevokeSession = Rpc.make('RevokeSession', {
  payload: { id: Schema.String },
}).middleware(Auth)
