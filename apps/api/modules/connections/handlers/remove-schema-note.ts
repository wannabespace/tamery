import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { SchemaNotes } from '../schema-notes'

export const removeSchemaNoteHandler = ConnectionsRpcs.toLayerHandler(
  'RemoveSchemaNote',
  Effect.gen(function* makeRemoveSchemaNote() {
    const schemaNotes = yield* SchemaNotes
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        schemaNotes.remove(user.id, id)
      )
  })
)
