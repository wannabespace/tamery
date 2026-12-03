import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Connection } from './create-connection'

export const ConnectionEvents = Rpc.make('ConnectionEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Connection), KeepAlive]),
}).middleware(Auth)
