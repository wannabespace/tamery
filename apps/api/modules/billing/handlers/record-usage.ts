import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Usage } from '../usage'

export const recordUsageHandler = BillingRpcs.toLayerHandler(
  'RecordUsage',
  Effect.gen(function* makeRecordUsage() {
    const usage = yield* Usage
    return ({ feature }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        usage.record(user.id, feature)
      )
  })
)
