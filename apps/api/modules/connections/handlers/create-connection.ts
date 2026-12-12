import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const createConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'CreateConnection',
  Effect.gen(function* makeCreateConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.create(user.id, input)
      ).pipe(Db.orDie)
  })
)
