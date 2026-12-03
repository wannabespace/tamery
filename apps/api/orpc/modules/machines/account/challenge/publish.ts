import { MachinesRpcs } from '~/modules/machines/rpcs'
import { PublishSignInChallenge } from '~/modules/machines/rpcs/publish-sign-in-challenge'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const publish = orpc
  .use(authMiddleware)
  .input(PublishSignInChallenge.payloadSchema)
  .effect(function* publishHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('PublishSignInChallenge')
    return yield* handler(input, legacyCall)
  })
