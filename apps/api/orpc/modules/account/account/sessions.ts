import { Effect } from 'effect'

import { Sessions } from '~/modules/account/sessions'
import { authMiddleware, orpc } from '~/orpc'

export const sessions = orpc
  .use(authMiddleware)
  .effect(function* sessionsHandler({ context }) {
    return yield* Effect.andThen(Sessions, (service) =>
      service.list(context.user.id, context.session.id)
    )
  })
