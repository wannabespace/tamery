import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { Sessions } from '../../sessions'

export const sessions = orpc
  .use(authMiddleware)
  .effect(function* sessionsHandler({ context }) {
    return yield* Effect.andThen(Sessions, (service) =>
      service.list(context.user.id, context.session.id)
    )
  })
