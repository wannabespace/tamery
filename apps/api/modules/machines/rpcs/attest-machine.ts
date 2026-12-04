import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit, UserRateLimit } from '../../../rpc/middleware'
import { Attestation } from './schemas'

export const AttestMachine = Rpc.make('AttestMachine', {
  defect: RpcDefect,
  payload: Attestation,
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-attest',
    limit: 30,
    window: '1 minute',
  })
