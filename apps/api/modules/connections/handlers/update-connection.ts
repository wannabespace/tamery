import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../connections'
import { ConnectionsRpcs } from '../rpcs'

export const updateConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'UpdateConnection',
  Effect.gen(function* makeUpdateConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.update(user.id, input)
      )
  })
)
