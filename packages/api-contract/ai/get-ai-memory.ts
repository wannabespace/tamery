import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const GetAiMemory = makeRpc('GetAiMemory', {
  success: Schema.String,
}).middleware(Auth)
