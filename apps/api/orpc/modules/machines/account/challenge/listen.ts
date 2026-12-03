import { ChallengePayload, MachinesRpcs } from '~/modules/machines/rpcs'
import { legacyCall, orpc } from '~/orpc'
import { legacyStream } from '~/orpc/lib/sync'

export const listen = orpc
  .input(ChallengePayload)
  .effect(function* listenHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('ListenSignInChallenge')
    return yield* legacyStream(handler(input, legacyCall))
  })
