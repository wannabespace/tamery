import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionResources } from '../../resources'
import type { IdPayload } from '../../rpcs'

export const remove = Effect.fn('connectionsResources.remove')(function* remove(
  input: typeof IdPayload.Type
) {
  const { user } = yield* CurrentSession
  const connectionResources = yield* ConnectionResources
  yield* connectionResources.remove(user.id, input.id)
})
