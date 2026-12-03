import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SafeEntryName } from './remove-safe-entry'

export const GetSafeEntryValues = Rpc.make('GetSafeEntryValues', {
  payload: { names: Schema.Array(SafeEntryName) },
  success: Schema.mutable(
    Schema.Array(Schema.Struct({ name: Schema.String, value: Schema.String }))
  ),
}).middleware(Auth)
