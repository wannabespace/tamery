import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SafeEntryName } from './schemas'

export const GetSafeEntryValues = makeRpc('GetSafeEntryValues', {
  payload: { names: Schema.Array(SafeEntryName) },
  success: Schema.Array(
    Schema.Struct({ name: Schema.String, value: Schema.String })
  ),
}).middleware(Auth)
