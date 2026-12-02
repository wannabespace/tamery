import { Effect } from 'effect'

import { MaybeSession, RequestInfo } from '~/rpc/context'

import { Banner } from '../banner'

export const banner = Effect.fn(function* banner() {
  const { user } = yield* MaybeSession
  const { isAppOutdated } = yield* RequestInfo
  return yield* Effect.andThen(Banner, (service) =>
    service.get({ isAppOutdated, userId: user?.id ?? null })
  )
})
