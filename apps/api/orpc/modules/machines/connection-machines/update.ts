import { MachinesRpcs } from '~/modules/machines/rpcs'
import { UpdateConnectionMachine } from '~/modules/machines/rpcs/update-connection-machine'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(UpdateConnectionMachine.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('UpdateConnectionMachine')
    return yield* handler(input, legacyCall)
  })
