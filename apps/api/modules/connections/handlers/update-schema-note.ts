import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionsRpcs } from '../rpcs'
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
