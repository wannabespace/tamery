import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SchemaNotesCreatePayload } from '../../rpcs'
import { SchemaNotes } from '../../schema-notes'

export const create = Effect.fn('schemaNotes.create')(function* create(
  input: typeof SchemaNotesCreatePayload.Type
) {
  const { user } = yield* CurrentSession
  const schemaNotes = yield* SchemaNotes
  return yield* schemaNotes.create(user.id, input)
})
