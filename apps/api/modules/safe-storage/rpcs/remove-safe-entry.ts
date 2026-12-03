import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './schemas'

export const RemoveSafeEntry = Rpc.make('RemoveSafeEntry', {
  payload: { name: SafeEntryName },
}).middleware(Auth)
