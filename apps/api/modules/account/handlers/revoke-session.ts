import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession } from '~/rpc/context'

import { AccountRpcs } from '../rpcs'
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
      })
  })
)
