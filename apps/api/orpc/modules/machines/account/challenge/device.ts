import { GetSignInDevice, MachinesRpcs } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const device = orpc
  .use(authMiddleware)
  .input(GetSignInDevice.payloadSchema)
  .effect(function* deviceHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('GetSignInDevice')
    return yield* handler(input, legacyCall)
  })
