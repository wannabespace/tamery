import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Connections } from '../connections'

export const moveConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'MoveConnection',
  Effect.gen(function* makeMoveConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.move(user.id, input)
      )
  })
)
