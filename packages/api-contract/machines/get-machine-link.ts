import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { LinkKey } from './schemas'

export const GetMachineLink = makeRpc('GetMachineLink', {
  payload: { machineId: Uuid7 },
  success: Schema.NullOr(
    Schema.Struct({
      ownerId: Schema.String,
      ownerName: Schema.String,
      publicKey: Schema.NullOr(LinkKey),
    })
  ),
}).middleware(Auth)
