import { MachinesRpcs } from '~/modules/machines/rpcs'
import { VerifyMachineAttestation } from '~/modules/machines/rpcs/verify-machine-attestation'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const verify = orpc
  .use(authMiddleware)
  .input(VerifyMachineAttestation.payloadSchema)
  .effect(function* verifyHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler(
      'VerifyMachineAttestation'
    )
    return yield* handler(input, legacyCall)
  })
