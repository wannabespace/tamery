import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveSavedQuery = makeRpc('RemoveSavedQuery', {
  payload: { id: Uuid7 },
}).middleware(Auth)
