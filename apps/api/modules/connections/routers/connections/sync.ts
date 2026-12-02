import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import type { SyncPayload } from '~/rpc/schemas'

import { Connections } from '../../connections'

export const sync = Effect.fn('connections.sync')(function* sync(
  input: typeof SyncPayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  return yield* connections.sync(user.id, input)
})
