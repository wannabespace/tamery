import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { LinkPush } from './schemas'

export const PushMachineRelay = makeRpc('PushMachineRelay', {
  payload: {
    ...LinkPush.fields,
    linkId: Uuid7,
    machineId: Uuid7,
    relayId: Uuid7,
  },
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-relay-push',
    limit: 1200,
    window: '1 minute',
  })
