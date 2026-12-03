import { RemovePayload, MachinesRpcs } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemovePayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RemoveConnectionMachine')
    return yield* handler(input, legacyCall)
  })
