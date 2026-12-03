import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { BillingRpcs } from '../rpcs'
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
