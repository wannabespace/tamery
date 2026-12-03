import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Row } from './create-connection-machine'

export const Machine = Schema.Struct({
  ...Row,
  name: Schema.String,
  seenAt: Schema.Date,
  urls: Schema.mutable(Schema.Array(Schema.String)),
})

export const MachineEvents = Rpc.make('MachineEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Machine), KeepAlive]),
}).middleware(Auth)
