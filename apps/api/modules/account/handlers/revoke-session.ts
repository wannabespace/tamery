import { AccountRpcs } from '@tamery/api-contract/account'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'

import { Sessions } from '../sessions'

export const revokeSessionHandler = AccountRpcs.toLayerHandler(
  'RevokeSession',
  Effect.gen(function* makeRevokeSession() {
    const sessions = yield* Sessions
    return ({ id }) =>
      Effect.gen(function* revokeSession() {
        const { user } = yield* CurrentSession
        const token = yield* sessions.getToken(user.id, id)
        if (token) {
          yield* Effect.promise(async () => {
            const authContext = await auth.$context
            await authContext.internalAdapter.deleteSession(token)
          })
        }
      }).pipe(Db.orDie)
  })
)
