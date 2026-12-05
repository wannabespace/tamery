import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { makeRpc } from '../rpc'
import { Attestation } from './schemas'

export const AttestMachine = makeRpc('AttestMachine', {
  payload: Attestation,
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-attest',
    limit: 30,
    window: '1 minute',
  })
