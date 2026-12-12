import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const updateConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'UpdateConnection',
  Effect.gen(function* makeUpdateConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.update(user.id, input)
      ).pipe(Db.orDie)
  })
)
