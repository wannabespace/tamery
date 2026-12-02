import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../../connections'
import type { ConnectionsUpdatePayload } from '../../rpcs'

export const update = Effect.fn('connections.update')(function* update(
  input: typeof ConnectionsUpdatePayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  return yield* connections.update(user.id, input)
})
