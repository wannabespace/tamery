import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Credits } from '../credits'

export const getCreditsHandler = BillingRpcs.toLayerHandler(
  'GetCredits',
  Effect.gen(function* makeGetCredits() {
    const credits = yield* Credits
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => credits.get(user.id)).pipe(
        Db.orDie
      )
  })
)
