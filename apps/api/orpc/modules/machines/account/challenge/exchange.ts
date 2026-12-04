import { MachinesRpcs } from '~/modules/machines/rpcs'
import { ExchangeSignInChallenge } from '~/modules/machines/rpcs/exchange-sign-in-challenge'
import { legacyCall, orpc } from '~/orpc'

export const exchange = orpc
  .input(ExchangeSignInChallenge.payloadSchema)
  .effect(function* exchangeHandler({ input }) {
    const handler = yield* MachinesRpcs.accessHandler('ExchangeSignInChallenge')
    return yield* handler(input, legacyCall)
  })
