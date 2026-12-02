import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../../connections'
import type { ConnectionsResolvePayload } from '../../rpcs'

export const resolve = Effect.fn('connections.resolve')(function* resolve(
  input: typeof ConnectionsResolvePayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  return yield* connections.resolve(user.id, input)
})
