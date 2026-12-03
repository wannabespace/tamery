import { TooManyRequests } from '@tamery/shared/errors/http'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'
import { Attestation } from './schemas'

export const AttestMachine = Rpc.make('AttestMachine', {
  error: TooManyRequests,
  payload: Attestation,
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'machine-attest',
    limit: 30,
    window: '1 minute',
  })
