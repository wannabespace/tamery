import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Credits } from '../credits'
import { BillingRpcs } from '../rpcs'

export const getCreditsHandler = BillingRpcs.toLayerHandler(
  'GetCredits',
  Effect.gen(function* makeGetCredits() {
    const credits = yield* Credits
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => credits.get(user.id))
  })
)
