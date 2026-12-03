import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { schemaNotesUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'
import { z } from 'zod'

import { SchemaNotes } from '~/modules/connections/schema-notes'
import { authMiddleware, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(
    schemaNotesUpdateSchema
      .pick({ id: true })
      .required()
      .extend({ note: z.string().max(SCHEMA_NOTE_LIMIT).optional() })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(SchemaNotes, (notes) =>
      notes.update(context.user.id, input)
    )
  })
