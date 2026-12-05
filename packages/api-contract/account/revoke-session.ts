import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const RevokeSession = makeRpc('RevokeSession', {
  payload: { id: Schema.String },
}).middleware(Auth)
