import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveAiProvider = Rpc.make('RemoveAiProvider', {
  payload: { id: Uuid7 },
}).middleware(Auth)
