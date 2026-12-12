import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Connections } from '../connections'

export const moveConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'MoveConnection',
  Effect.gen(function* makeMoveConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.move(user.id, input)
      ).pipe(Db.orDie)
  })
)
