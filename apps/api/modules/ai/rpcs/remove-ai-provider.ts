import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { ProviderId } from './list-ai-providers'

export const RemoveAiProvider = Rpc.make('RemoveAiProvider', {
  payload: { id: ProviderId },
}).middleware(Auth)
