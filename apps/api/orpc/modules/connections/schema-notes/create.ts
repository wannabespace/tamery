import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { schemaNotesInsertSchema } from '@tamery/db/schema'
import { Effect } from 'effect'
import { z } from 'zod'

import { SchemaNotes } from '~/modules/connections/schema-notes'
import { authMiddleware, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(
    schemaNotesInsertSchema
      .omit({ updatedAt: true, userId: true })
      .extend({ note: z.string().max(SCHEMA_NOTE_LIMIT) })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* createHandler({ context, input }) {
    return yield* Effect.andThen(SchemaNotes, (notes) =>
      notes.create(context.user.id, input)
    )
  })
