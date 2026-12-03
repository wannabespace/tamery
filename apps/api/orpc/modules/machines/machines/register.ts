import { MachinesRpcs } from '~/modules/machines/rpcs'
import { RegisterMachine } from '~/modules/machines/rpcs/register-machine'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const register = orpc
  .use(authMiddleware)
  .input(RegisterMachine.payloadSchema)
  .effect(function* registerHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RegisterMachine')
    return yield* handler(input, legacyCall)
  })
