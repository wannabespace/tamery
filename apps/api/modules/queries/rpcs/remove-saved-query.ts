import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveSavedQuery = Rpc.make('RemoveSavedQuery', {
  payload: { id: Uuid7 },
}).middleware(Auth)
