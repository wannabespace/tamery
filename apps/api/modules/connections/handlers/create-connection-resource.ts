import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionResources } from '../resources'
import { ConnectionsRpcs } from '../rpcs'

export const createConnectionResourceHandler = ConnectionsRpcs.toLayerHandler(
  'CreateConnectionResource',
  Effect.gen(function* makeCreateConnectionResource() {
    const resources = yield* ConnectionResources
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.create(user.id, input)
      )
  })
)
