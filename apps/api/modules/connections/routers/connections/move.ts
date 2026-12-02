import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Connections } from '../../connections'
import type { ConnectionsMovePayload } from '../../rpcs'

export const move = Effect.fn('connections.move')(function* move(
  input: typeof ConnectionsMovePayload.Type
) {
  const { user } = yield* CurrentSession
  const connections = yield* Connections
  yield* connections.move(user.id, input)
})
