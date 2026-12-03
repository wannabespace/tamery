import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionsRpcs } from '../rpcs'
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
