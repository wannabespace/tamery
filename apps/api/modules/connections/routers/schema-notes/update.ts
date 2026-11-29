import { SCHEMA_NOTE_LIMIT } from '@tamery/ai/schema-notes'
import { schemaNotesUpdateSchema } from '@tamery/db/schema'
import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { SchemaNotes } from '../../schema-notes'

export const update = orpc
  .use(authMiddleware)
  .input(
    schemaNotesUpdateSchema
      .pick('id')
      .required()
      .merge({ 'note?': `string <= ${SCHEMA_NOTE_LIMIT}` })
  )
  .errors({ NOT_FOUND: {} })
  .effect(function* updateHandler({ context, input }) {
    return yield* Effect.andThen(SchemaNotes, (notes) =>
      notes.update(context.user.id, input)
    )
  })
