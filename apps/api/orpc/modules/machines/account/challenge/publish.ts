import { MachinesRpcs, PublishSignInChallenge } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const publish = orpc
  .use(authMiddleware)
  .input(PublishSignInChallenge.payloadSchema)
  .effect(function* publishHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('PublishSignInChallenge')
    return yield* handler(input, legacyCall)
  })
