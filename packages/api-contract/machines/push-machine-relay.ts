import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { LinkPush } from './schemas'

export const PushMachineRelay = makeRpc('PushMachineRelay', {
  payload: { ...LinkPush.fields, relayId: Uuid7 },
}).middleware(Auth)
