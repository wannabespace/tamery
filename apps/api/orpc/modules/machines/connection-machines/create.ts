import { MachinesRpcs } from '~/modules/machines/rpcs'
import { CreateConnectionMachine } from '~/modules/machines/rpcs/create-connection-machine'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateConnectionMachine.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('CreateConnectionMachine')
    return yield* handler(input, legacyCall)
  })
