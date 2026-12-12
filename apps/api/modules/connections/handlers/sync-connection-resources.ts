import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ConnectionResources } from '../resources'

export const syncConnectionResourcesHandler = ConnectionsRpcs.toLayerHandler(
  'SyncConnectionResources',
  Effect.gen(function* makeSyncConnectionResources() {
    const resources = yield* ConnectionResources
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.sync(user.id, input)
      ).pipe(Db.orDie)
  })
)
