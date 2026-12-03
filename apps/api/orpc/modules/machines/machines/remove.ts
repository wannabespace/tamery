import { MachinesRpcs, RemoveMachine } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveMachine.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('RemoveMachine')
    return yield* handler(input, legacyCall)
  })
