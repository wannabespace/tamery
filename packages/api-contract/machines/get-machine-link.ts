import { LinkKey } from '@tamery/shared/machine-link'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, RateLimit, UserRateLimit } from '../middleware'

export const GetMachineLink = makeRpc('GetMachineLink', {
  payload: { machineId: Uuid7 },
  success: Schema.NullOr(
    Schema.Struct({
      ownerId: Schema.String,
      ownerName: Schema.String,
      publicKey: Schema.NullOr(LinkKey),
    })
  ),
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-link-key',
    limit: 60,
    window: '1 minute',
  })
