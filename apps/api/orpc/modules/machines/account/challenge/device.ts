import { ChallengePayload, MachinesRpcs } from '~/modules/machines/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const device = orpc
  .use(authMiddleware)
  .input(ChallengePayload)
  .effect(function* deviceHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('GetSignInDevice')
    return yield* handler(input, legacyCall)
  })
