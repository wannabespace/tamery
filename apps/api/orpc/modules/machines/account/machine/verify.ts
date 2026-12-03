import {
  MachineAttestationPayload,
  MachinesRpcs,
} from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const verify = orpc
  .use(authMiddleware)
  .input(MachineAttestationPayload)
  .effect(function* verifyHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler(
      'VerifyMachineAttestation'
    )
    return yield* handler(input, legacyCall)
  })
