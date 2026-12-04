import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './schemas'

export const RemoveSafeEntry = Rpc.make('RemoveSafeEntry', {
  defect: RpcDefect,
  payload: { name: SafeEntryName },
}).middleware(Auth)
