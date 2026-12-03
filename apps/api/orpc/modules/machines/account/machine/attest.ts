import {
  MachineAttestationPayload,
  MachinesRpcs,
} from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const attest = orpc
  .use(authMiddleware)
  .input(MachineAttestationPayload)
  .effect(function* attestHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('AttestMachine')
    return yield* handler(input, legacyCall)
  })
