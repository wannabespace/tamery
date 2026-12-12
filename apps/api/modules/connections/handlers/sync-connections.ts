import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const syncConnectionsHandler = ConnectionsRpcs.toLayerHandler(
  'SyncConnections',
  Effect.gen(function* makeSyncConnections() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.sync(user.id, input)
      ).pipe(Db.orDie)
  })
)
