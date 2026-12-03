import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionResources } from '../resources'
import { ConnectionsRpcs } from '../rpcs'

export const removeConnectionResourceHandler = ConnectionsRpcs.toLayerHandler(
  'RemoveConnectionResource',
  Effect.gen(function* makeRemoveConnectionResource() {
    const resources = yield* ConnectionResources
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.remove(user.id, id)
      )
  })
)
