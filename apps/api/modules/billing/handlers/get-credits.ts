import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Credits } from '../credits'

export const getCreditsHandler = BillingRpcs.toLayerHandler(
  'GetCredits',
  Effect.gen(function* makeGetCredits() {
    const credits = yield* Credits
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => credits.get(user.id))
  })
)
