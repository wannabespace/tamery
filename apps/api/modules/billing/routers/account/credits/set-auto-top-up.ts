import { Effect, Schema } from 'effect'

import { orpc, permissionsMiddleware } from '~/orpc'
import { permissions } from '~/orpc/permissions'

import { Credits } from '../../../credits'
import { topUpAmount } from './amount'

export const setAutoTopUp = orpc
  .use(permissionsMiddleware)
  .input(
    Schema.Struct({
      amount: topUpAmount,
      enabled: Schema.Boolean,
      threshold: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    }).check(
      Schema.makeFilter(({ amount, threshold }) => threshold < amount, {
        expected: 'a threshold under the amount',
      })
    )
  )
  .errors({
    BAD_REQUEST: {
      message:
        'Auto top-up charges the card of your last top-up: add credits once first.',
    },
    FORBIDDEN: {
      message: 'Auto top-up needs a Pro plan; you can still turn it off.',
    },
  })
  // WARN: Turning it off needs no plan, or an account that lost Pro keeps being charged.
  .effect(function* setAutoTopUpHandler({ context, errors, input }) {
    if (input.enabled && !(yield* permissions.checkOrDie('ai.credits.buy'))) {
      return yield* Effect.fail(errors.FORBIDDEN())
    }
    const credits = yield* Credits
    if (!(yield* credits.setAutoTopUp(context.user.id, input))) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
  })
