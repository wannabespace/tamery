import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Credits } from '../../../credits'

export const get = Effect.fn(function* get() {
  const { user } = yield* CurrentSession
  return yield* Effect.andThen(Credits, (credits) => credits.get(user.id))
})
