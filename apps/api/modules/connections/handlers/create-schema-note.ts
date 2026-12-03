import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionsRpcs } from '../rpcs'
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
