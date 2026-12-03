import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const UuidV7 = Schema.String.check(Schema.isUUID(7))

export const RemoveConnectionMachine = Rpc.make('RemoveConnectionMachine', {
  payload: { id: UuidV7 },
}).middleware(Auth)
