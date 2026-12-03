import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../connections'
import { ConnectionsRpcs } from '../rpcs'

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
