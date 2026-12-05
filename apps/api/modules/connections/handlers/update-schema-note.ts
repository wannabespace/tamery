import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { SchemaNotes } from '../schema-notes'

export const updateSchemaNoteHandler = ConnectionsRpcs.toLayerHandler(
  'UpdateSchemaNote',
  Effect.gen(function* makeUpdateSchemaNote() {
    const schemaNotes = yield* SchemaNotes
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        schemaNotes.update(user.id, input)
      )
  })
)
