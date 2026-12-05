import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const SetAiProviderEnabled = makeRpc('SetAiProviderEnabled', {
  payload: { enabled: Schema.Boolean, id: Uuid7 },
}).middleware(Auth)
