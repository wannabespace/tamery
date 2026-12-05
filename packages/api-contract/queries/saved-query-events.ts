import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { SavedQuery } from './schemas'

export const SavedQueryEvents = Rpc.make('SavedQueryEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(SavedQuery),
}).middleware(Auth)
