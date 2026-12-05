import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RevokeSession = makeRpc('RevokeSession', {
  payload: { id: Schema.String },
}).middleware(Auth)
