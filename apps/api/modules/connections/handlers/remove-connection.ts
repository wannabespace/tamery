import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../connections'
import { ConnectionsRpcs } from '../rpcs'

export const removeConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'RemoveConnection',
  Effect.gen(function* makeRemoveConnection() {
    const connections = yield* Connections
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.remove(user.id, id)
      )
  })
)
