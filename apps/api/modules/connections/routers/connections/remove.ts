import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../../connections'
import type { IdPayload } from '../../rpcs'

export const remove = Effect.fn('connections.remove')(function* remove(
  input: typeof IdPayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  yield* connections.remove(user.id, input.id)
})
