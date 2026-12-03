import { Schema } from 'effect'

import { Shares } from '~/modules/shares/shares'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID()) }))
  .effect(function* removeHandler({ context, input }) {
    const shares = yield* Shares
    yield* shares.remove(context.user.id, input.id)
  })
