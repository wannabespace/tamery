import { machineAttestationInput } from '@tamery/shared/machine'

import { MachineAttestations } from '~/modules/machines/attestation'
import { authMiddleware, orpc, rateLimitMiddleware } from '~/orpc'

export const attest = orpc
  .use(authMiddleware)
  .use(
    rateLimitMiddleware({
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
