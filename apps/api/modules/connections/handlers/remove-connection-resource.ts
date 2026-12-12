import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ConnectionResources } from '../resources'

export const removeConnectionResourceHandler = ConnectionsRpcs.toLayerHandler(
  'RemoveConnectionResource',
  Effect.gen(function* makeRemoveConnectionResource() {
    const resources = yield* ConnectionResources
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.remove(user.id, id)
      ).pipe(Db.orDie)
  })
)
