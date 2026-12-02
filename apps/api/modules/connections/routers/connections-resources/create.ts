import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { ConnectionResources } from '../../resources'
import type { ConnectionsResourcesCreatePayload } from '../../rpcs'

export const create = Effect.fn('connectionsResources.create')(function* create(
  input: typeof ConnectionsResourcesCreatePayload.Type
) {
  const { user } = yield* CurrentSession
  const connectionResources = yield* ConnectionResources
  return yield* connectionResources.create(user.id, input)
})
