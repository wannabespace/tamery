import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const SetAiProviderEnabled = Rpc.make('SetAiProviderEnabled', {
  payload: { enabled: Schema.Boolean, id: Uuid7 },
}).middleware(Auth)
