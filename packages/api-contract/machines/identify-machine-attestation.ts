import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { Attestation } from './schemas'

export const IdentifyMachineAttestation = makeRpc(
  'IdentifyMachineAttestation',
  {
    payload: Attestation,
    success: Schema.NullOr(
      Schema.Struct({
        email: Schema.String,
        id: Schema.String,
        name: Schema.String,
      })
    ),
  }
)
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-identify',
    limit: 30,
    window: '1 minute',
  })
