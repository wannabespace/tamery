import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Connection } from './create-connection'

export const ConnectionEvents = Rpc.make('ConnectionEvents', {
  stream: true,
  success: SyncChange(Connection),
}).middleware(Auth)
