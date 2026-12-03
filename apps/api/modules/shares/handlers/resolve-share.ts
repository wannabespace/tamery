import { Effect } from 'effect'

import { ShareAccess } from '../access'
import { SharesRpcs } from '../rpcs'

export const resolveShareHandler = SharesRpcs.toLayerHandler(
  'ResolveShare',
  Effect.gen(function* makeResolveShare() {
    const access = yield* ShareAccess
    return (input) => access.resolve(input)
  })
)
