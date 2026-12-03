import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { AccountRpcs } from '../rpcs'
import { Sessions } from '../sessions'

export const listSessionsHandler = AccountRpcs.toLayerHandler(
  'ListSessions',
  Effect.gen(function* makeListSessions() {
    const sessions = yield* Sessions
    return () =>
      Effect.andThen(CurrentSession, ({ session, user }) =>
        sessions.list(user.id, session.id)
      )
  })
)
