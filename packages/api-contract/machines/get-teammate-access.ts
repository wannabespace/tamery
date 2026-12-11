import { makeRpc } from '@tamery/shared/rpc'
import { Uuid, Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'

/** WARN(security): Asked by the machine's owner on every teammate call; `null` means the teammate may not use the connection through this machine. */
export const GetTeammateAccess = makeRpc('GetTeammateAccess', {
  payload: { connectionId: Uuid, machineId: Uuid7, userId: Schema.String },
  success: Schema.NullOr(Schema.Literals(['read', 'write'])),
}).middleware(Auth)
