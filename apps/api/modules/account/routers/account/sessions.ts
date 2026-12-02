import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Sessions } from '../../sessions'

export const sessions = Effect.fn(function* sessions() {
  const { session, user } = yield* CurrentSession
  return yield* Effect.andThen(Sessions, (service) =>
    service.list(user.id, session.id)
  )
})
