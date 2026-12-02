import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { CurrentSession } from '~/rpc/context'

import type { RevokeSessionPayload } from '../../rpcs'
import { Sessions } from '../../sessions'

export const revokeSession = Effect.fn(function* revokeSession(
  input: typeof RevokeSessionPayload.Type
) {
  const { user } = yield* CurrentSession
  const token = yield* Effect.andThen(Sessions, (service) =>
    service.getToken(user.id, input.id)
  )

  if (token) {
    yield* Effect.promise(async () => {
      const authContext = await auth.$context
      await authContext.internalAdapter.deleteSession(token)
    })
  }
})
