import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'

export const RemoveAiProvider = makeRpc('RemoveAiProvider', {
  payload: { id: Uuid7 },
}).middleware(Auth)
