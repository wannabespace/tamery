import { Effect, Schema } from 'effect'

import { SchemaNotes } from '~/modules/connections/schema-notes'
import { authMiddleware, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ id: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(SchemaNotes, (notes) =>
      notes.remove(context.user.id, input.id)
    )
  })
