import { SAFE_ENTRY_NAME, SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'

const SafeEntryName = Schema.String.check(Schema.isPattern(SAFE_ENTRY_NAME))

export const ListSafeEntries = Rpc.make('ListSafeEntries', {
  success: Schema.mutable(
    Schema.Array(Schema.Struct({ createdAt: Schema.Date, name: Schema.String }))
  ),
}).middleware(Auth)

export const RemoveSafeEntry = Rpc.make('RemoveSafeEntry', {
  payload: { name: SafeEntryName },
}).middleware(Auth)

export const SetSafeEntry = Rpc.make('SetSafeEntry', {
  payload: {
    name: SafeEntryName,
    value: Schema.String.check(
      Schema.isMinLength(SAFE_VALUE_LENGTH.min),
      Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
    ),
  },
}).middleware(Auth)

export const GetSafeEntryValues = Rpc.make('GetSafeEntryValues', {
  payload: { names: Schema.Array(SafeEntryName) },
  success: Schema.mutable(
    Schema.Array(Schema.Struct({ name: Schema.String, value: Schema.String }))
  ),
}).middleware(Auth)

export const SafeStorageRpcs = RpcGroup.make(
  ListSafeEntries,
  RemoveSafeEntry,
  SetSafeEntry,
  GetSafeEntryValues
).middleware(RequestLog)
