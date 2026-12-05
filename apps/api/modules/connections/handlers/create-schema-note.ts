import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { SchemaNotes } from '../schema-notes'

export const createSchemaNoteHandler = ConnectionsRpcs.toLayerHandler(
  'CreateSchemaNote',
  Effect.gen(function* makeCreateSchemaNote() {
    const schemaNotes = yield* SchemaNotes
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        schemaNotes.create(user.id, input)
      )
  })
)
