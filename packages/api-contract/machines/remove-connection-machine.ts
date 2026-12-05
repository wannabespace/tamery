import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveConnectionMachine = makeRpc('RemoveConnectionMachine', {
  payload: { id: Uuid7 },
}).middleware(Auth)
