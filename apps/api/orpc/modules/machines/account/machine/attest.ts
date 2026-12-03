import { AttestMachine, MachinesRpcs } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const attest = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(AttestMachine))
  .input(AttestMachine.payloadSchema)
  .effect(function* attestHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('AttestMachine')
    return yield* handler(input, legacyCall)
  })
