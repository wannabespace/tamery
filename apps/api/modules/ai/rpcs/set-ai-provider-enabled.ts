import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ProviderId } from './list-ai-providers'

export const SetAiProviderEnabled = Rpc.make('SetAiProviderEnabled', {
  payload: { enabled: Schema.Boolean, id: ProviderId },
}).middleware(Auth)
