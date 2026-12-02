import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { IdPayload } from '../../rpcs'
import { SchemaNotes } from '../../schema-notes'

export const remove = Effect.fn('schemaNotes.remove')(function* remove(
  input: typeof IdPayload.Type
) {
  const { user } = yield* CurrentSession
  const schemaNotes = yield* SchemaNotes
  yield* schemaNotes.remove(user.id, input.id)
})
