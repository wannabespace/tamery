import { MachinesRpcs } from '~/modules/machines/rpcs'
import { ListenSignInChallenge } from '~/modules/machines/rpcs/listen-sign-in-challenge'
import { legacyCall, orpc } from '~/orpc'
import { legacyStream } from '~/orpc/lib/sync'

export const listen = orpc
  .input(ListenSignInChallenge.payloadSchema)
  .effect(function* listenHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('ListenSignInChallenge')
    return yield* legacyStream(handler(input, legacyCall))
  })
