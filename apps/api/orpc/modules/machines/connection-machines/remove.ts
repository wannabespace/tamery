import { MachinesRpcs } from '~/modules/machines/rpcs'
import { RemoveConnectionMachine } from '~/modules/machines/rpcs/remove-connection-machine'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveConnectionMachine.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RemoveConnectionMachine')
    return yield* handler(input, legacyCall)
  })
