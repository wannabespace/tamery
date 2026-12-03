import { ExchangeSignInChallenge, MachinesRpcs } from '~/modules/machines/rpcs'
import { legacyCall, orpc } from '~/orpc'

export const exchange = orpc
  .input(ExchangeSignInChallenge.payloadSchema)
  .effect(function* exchangeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('ExchangeSignInChallenge')
    return yield* handler(input, legacyCall)
  })
