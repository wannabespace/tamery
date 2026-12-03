import { machineAttestationInput } from '@tamery/shared/machine'

import { authMiddleware, orpc, keyedRateLimitMiddleware } from '~/orpc'

import { MachineAttestations } from '../../../attestation'

export const attest = orpc
  .use(authMiddleware)
  .use(
    keyedRateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 30,
      prefix: 'machine-attest:',
      window: '1 minute',
    })
  )
  .input(machineAttestationInput)
  .effect(function* attestHandler({ context, input }) {
    const attestations = yield* MachineAttestations
    yield* attestations.set(input.nonce, input.origin, context.user.id)
  })
