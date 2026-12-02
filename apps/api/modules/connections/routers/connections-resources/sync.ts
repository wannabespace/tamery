import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import type { SyncPayload } from '~/rpc/schemas'

import { ConnectionResources } from '../../resources'

export const sync = Effect.fn('connectionsResources.sync')(function* sync(
  input: typeof SyncPayload.Type
) {
  const { user } = yield* CurrentSession
  const connectionResources = yield* ConnectionResources
  return yield* connectionResources.sync(user.id, input)
})
