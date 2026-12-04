import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionResources } from '../resources'
import { ConnectionsRpcs } from '../rpcs'

export const syncConnectionResourcesHandler = ConnectionsRpcs.toLayerHandler(
  'SyncConnectionResources',
  Effect.gen(function* makeSyncConnectionResources() {
    const resources = yield* ConnectionResources
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.sync(user.id, input)
      )
  })
)
