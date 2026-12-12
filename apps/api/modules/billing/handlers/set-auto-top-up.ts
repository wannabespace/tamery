import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { CREDIT_TOP_UP } from '@tamery/shared/billing/credits'
import { AutoTopUpNeedsCard } from '@tamery/shared/errors/billing'
import { BadRequest, Forbidden } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { permissions } from '~/rpc/permissions'

import { Credits } from '../credits'

export const setAutoTopUpHandler = BillingRpcs.toLayerHandler(
  'SetAutoTopUp',
  Effect.gen(function* makeSetAutoTopUp() {
    const credits = yield* Credits
    return (input) =>
      Effect.gen(function* setAutoTopUp() {
        const { user } = yield* CurrentSession
        if (
          input.enabled &&
          !(yield* permissions.checkOrDie('ai.credits.buy'))
        ) {
          return yield* new Forbidden({
            message: 'Auto top-up needs a Pro plan; you can still turn it off.',
          })
        }
        const { autoTopUp } = yield* credits.get(user.id)
        const settings = {
          amount:
            input.amount ?? autoTopUp.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
          enabled: input.enabled ?? autoTopUp.enabled,
          threshold:
            input.threshold ??
            autoTopUp.threshold ??
            CREDIT_TOP_UP.autoTopUpThreshold,
        }
        if (settings.threshold >= settings.amount) {
          return yield* new BadRequest({
            message: 'The threshold must be under the amount added.',
          })
        }
        const saved = yield* credits.setAutoTopUp(user.id, settings)
        if (!saved) {
          return yield* new AutoTopUpNeedsCard()
        }
        return saved
      }).pipe(Db.orDie)
  })
)
