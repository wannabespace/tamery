import { AiAccess, CurrentSession, Payer } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import type { AiProviders } from '~/modules/billing'

import { getUnpaidError } from './answer'

// WARN(security): A chat pinned to one provider sends what it read to no other company, so its side calls take the pin too.
export const payForChat = Effect.fn(function* payForChat(
  aiProviders: AiProviders['Service'],
  providerId: string | undefined
) {
  if (providerId === undefined) {
    return yield* Payer
  }
  const access = yield* AiAccess
  const { user } = yield* CurrentSession
  return (
    (yield* aiProviders.payFor({ ...access, user }, providerId)) ??
    (yield* getUnpaidError(access, providerId))
  )
})
