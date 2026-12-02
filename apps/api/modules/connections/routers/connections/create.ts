import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../../connections'
import type { ConnectionsCreatePayload } from '../../rpcs'

export const create = Effect.fn('connections.create')(function* create(
  input: typeof ConnectionsCreatePayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  return yield* connections.create(user.id, input)
})
