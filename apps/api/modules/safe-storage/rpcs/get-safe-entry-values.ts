import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './schemas'

export const GetSafeEntryValues = Rpc.make('GetSafeEntryValues', {
  defect: RpcDefect,
  payload: { names: Schema.Array(SafeEntryName) },
  success: Schema.Array(
    Schema.Struct({ name: Schema.String, value: Schema.String })
  ),
}).middleware(Auth)
