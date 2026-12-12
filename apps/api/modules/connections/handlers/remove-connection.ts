import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const removeConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'RemoveConnection',
  Effect.gen(function* makeRemoveConnection() {
    const connections = yield* Connections
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.remove(user.id, id)
      ).pipe(Db.orDie)
  })
)
