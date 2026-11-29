import { machineAttestationInput } from '@tamery/shared/machine'

import { authMiddleware, orpc } from '~/orpc'

import { MachineAttestations } from '../../../attestation'

export const verify = orpc
  .use(authMiddleware)
  .input(machineAttestationInput)
  .effect(function* verifyHandler({ context, input }) {
    const attestations = yield* MachineAttestations
    return (
      (yield* attestations.take(input.nonce, input.origin)) === context.user.id
    )
  })
