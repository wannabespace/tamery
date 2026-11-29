import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { type } from 'arktype'
import { Effect } from 'effect'

import { orpc, permissionsMiddleware } from '~/orpc'

import { credits } from '../../../credits'

const amount = type.number
  .divisibleBy(1)
  .atLeast(CREDIT_TOP_UP.min)
  .atMost(CREDIT_TOP_UP.max)

export const setAutoTopUp = orpc
  .use(permissionsMiddleware)
  .input(
    type({
      amount,
      enabled: 'boolean',
      threshold: type.number.divisibleBy(1).atLeast(0),
    }).narrow(
      ({ amount: topUp, threshold }, ctx) =>
        threshold < topUp || ctx.reject('a threshold under the amount')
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
    if (input.enabled && !context.permissions.check('ai.credits.buy')) {
      return yield* Effect.fail(errors.FORBIDDEN())
    }
    if (!(yield* credits.setAutoTopUp(context.user.id, input))) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
  })
