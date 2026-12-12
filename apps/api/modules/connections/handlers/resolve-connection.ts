import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const resolveConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'ResolveConnection',
  Effect.gen(function* makeResolveConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.resolve(user.id, input)
      ).pipe(Db.orDie)
  })
)
