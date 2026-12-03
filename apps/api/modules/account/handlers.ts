import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession } from '~/rpc/context'

import { AccountRpcs } from './rpcs'
import { Sessions } from './sessions'
import { Users } from './users'

export const accountHandlers = AccountRpcs.toLayer(
  Effect.gen(function* makeAccountHandlers() {
    const sessions = yield* Sessions
    const users = yield* Users

    return AccountRpcs.of({
      RevokeSession: ({ id }) =>
        Effect.gen(function* revokeSession() {
          const { user } = yield* CurrentSession
          const token = yield* sessions.getToken(user.id, id)
          if (token) {
            yield* Effect.promise(async () => {
              const authContext = await auth.$context
              await authContext.internalAdapter.deleteSession(token)
            })
          }
        }),
      ListSessions: () =>
        Effect.andThen(CurrentSession, ({ session, user }) =>
          sessions.list(user.id, session.id)
        ),
      // WARN(security): Unauthenticated: no passkey must answer the same as no account, or this reveals who signed up.
      HasPasskey: ({ email }) => users.hasPasskey(email),
      GetUserCount: () => users.getPublicCount,
    })
  })
)
