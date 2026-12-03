import { Effect, Schema } from 'effect'

import { auth } from '~/lib/auth'
import { Sessions } from '~/modules/account/sessions'
import { authMiddleware, orpc } from '~/orpc'

export const revokeSession = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String }))
  .effect(function* revokeSessionHandler({ context, input }) {
    const token = yield* Effect.andThen(Sessions, (service) =>
      service.getToken(context.user.id, input.id)
    )

    if (token) {
      yield* Effect.promise(async () => {
        const authContext = await auth.$context
        await authContext.internalAdapter.deleteSession(token)
      })
    }
  })
