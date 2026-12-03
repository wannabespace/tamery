import { MachinesRpcs } from '~/modules/machines/rpcs'
import { RemoveMachine } from '~/modules/machines/rpcs/remove-machine'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveMachine.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RemoveMachine')
    return yield* handler(input, legacyCall)
  })
