import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../connections'
import { ConnectionsRpcs } from '../rpcs'

export const createConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'CreateConnection',
  Effect.gen(function* makeCreateConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.create(user.id, input)
      )
  })
)
