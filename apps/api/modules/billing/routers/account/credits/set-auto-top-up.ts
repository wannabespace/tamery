import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { AutoTopUpNeedsCard } from '@tamery/shared/errors/billing'
import { BadRequest, Forbidden } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { permissions } from '~/rpc/permissions'

import { Credits } from '../../../credits'
import type { CreditsSetAutoTopUpPayload } from '../../../rpcs'

export const setAutoTopUp = Effect.fn(function* setAutoTopUp(
  input: typeof CreditsSetAutoTopUpPayload.Type
) {
  const { user } = yield* CurrentSession
  if (input.enabled && !(yield* permissions.checkOrDie('ai.credits.buy'))) {
    return yield* new Forbidden({
      message: 'Auto top-up needs a Pro plan; you can still turn it off.',
    })
  }
  const credits = yield* Credits
  const { autoTopUp } = yield* credits.get(user.id)
  const settings = {
    amount: input.amount ?? autoTopUp.amount ?? CREDIT_TOP_UP.autoTopUpAmount,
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
})
