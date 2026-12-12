import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { ConnectionResources } from '../resources'

export const createConnectionResourceHandler = ConnectionsRpcs.toLayerHandler(
  'CreateConnectionResource',
  Effect.gen(function* makeCreateConnectionResource() {
    const resources = yield* ConnectionResources
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        resources.create(user.id, input)
      ).pipe(Db.orDie)
  })
)
