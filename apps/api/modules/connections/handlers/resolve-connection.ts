import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../connections'
import { ConnectionsRpcs } from '../rpcs'

export const resolveConnectionHandler = ConnectionsRpcs.toLayerHandler(
  'ResolveConnection',
  Effect.gen(function* makeResolveConnection() {
    const connections = yield* Connections
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        connections.resolve(user.id, input)
      )
  })
)
