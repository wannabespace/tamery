import { MachinesRegisterPayload, MachinesRpcs } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const register = orpc
  .use(authMiddleware)
  .input(MachinesRegisterPayload)
  .effect(function* registerHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RegisterMachine')
    return yield* handler(input, legacyCall)
  })
