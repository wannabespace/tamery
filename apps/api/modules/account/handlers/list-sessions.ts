import { AccountRpcs } from '@tamery/api-contract/account'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Sessions } from '../sessions'

export const listSessionsHandler = AccountRpcs.toLayerHandler(
  'ListSessions',
  Effect.gen(function* makeListSessions() {
    const sessions = yield* Sessions
    return () =>
      Effect.andThen(CurrentSession, ({ session, user }) =>
        sessions.list(user.id, session.id)
      ).pipe(Db.orDie)
  })
)
