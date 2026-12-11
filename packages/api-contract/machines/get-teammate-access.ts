import { makeRpc } from '@tamery/shared/rpc'
import { Uuid, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, RateLimit, UserRateLimit } from '../middleware'

/** WARN(security): Asked by the machine's owner on every teammate call; a connection left out may not run through this machine for the teammate, and only on its `resources`. */
export const GetTeammateAccess = makeRpc('GetTeammateAccess', {
  payload: {
    connectionIds: Schema.Array(Uuid).check(Schema.isMaxLength(256)),
    machineId: Uuid7,
    userId: Schema.String,
  },
  success: Schema.Array(
    Schema.Struct({
      access: Schema.Literals(['read', 'write']),
      connectionId: Schema.String,
      resources: Schema.Array(Schema.String),
    })
  ),
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'machine-teammate-access',
    limit: 600,
    window: '1 minute',
  })
