import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { Effect, Schema } from 'effect'

import { Credits } from '~/modules/billing/credits'
import { orpc, permissionsMiddleware } from '~/orpc'
import { permissions } from '~/orpc/permissions'

import { topUpAmount } from './amount'

export const setAutoTopUp = orpc
  .use(permissionsMiddleware)
  .input(
    Schema.Struct({
      amount: Schema.optionalKey(topUpAmount),
      enabled: Schema.optionalKey(Schema.Boolean),
      threshold: Schema.optionalKey(
        Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
      ),
    })
  )
  .errors({
    BAD_REQUEST: { message: 'The threshold must be under the amount added.' },
    FORBIDDEN: {
      message: 'Auto top-up needs a Pro plan; you can still turn it off.',
    },
    PRECONDITION_FAILED: {
      message:
        'Auto top-up charges the card of your last top-up: add credits once first.',
    },
  })
  .effect(function* setAutoTopUpHandler({ context, errors, input }) {
    if (input.enabled && !(yield* permissions.checkOrDie('ai.credits.buy'))) {
      return yield* Effect.fail(errors.FORBIDDEN())
    }
    const credits = yield* Credits
    const { autoTopUp } = yield* credits.get(context.user.id)
    const settings = {
      amount: input.amount ?? autoTopUp.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
      enabled: input.enabled ?? autoTopUp.enabled,
      threshold:
        input.threshold ??
        autoTopUp.threshold ??
        CREDIT_TOP_UP.autoTopUpThreshold,
    }
    if (settings.threshold >= settings.amount) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
    const saved = yield* credits.setAutoTopUp(context.user.id, settings)
    if (!saved) {
      return yield* Effect.fail(errors.PRECONDITION_FAILED())
    }
    return saved
  })
