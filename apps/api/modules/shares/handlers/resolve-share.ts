import { SharesRpcs } from '@tamery/api-contract/shares'
import { Effect } from 'effect'

import { ShareAccess } from '../access'

export const resolveShareHandler = SharesRpcs.toLayerHandler(
  'ResolveShare',
  Effect.gen(function* makeResolveShare() {
    const access = yield* ShareAccess
    return (input) => access.resolve(input)
  })
)
