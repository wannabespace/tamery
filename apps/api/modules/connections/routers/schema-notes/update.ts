import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SchemaNotesUpdatePayload } from '../../rpcs'
import { SchemaNotes } from '../../schema-notes'

export const update = Effect.fn('schemaNotes.update')(function* update(
  input: typeof SchemaNotesUpdatePayload.Type
) {
  const { user } = yield* CurrentSession
  const schemaNotes = yield* SchemaNotes
  return yield* schemaNotes.update(user.id, input)
})
