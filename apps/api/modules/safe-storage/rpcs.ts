import { SAFE_ENTRY_NAME, SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'

const SafeEntryName = Schema.String.check(Schema.isPattern(SAFE_ENTRY_NAME))

export const SafeEntriesRemovePayload = Schema.Struct({ name: SafeEntryName })

export const SafeEntriesSetPayload = Schema.Struct({
  name: SafeEntryName,
  value: Schema.String.check(
    Schema.isMinLength(SAFE_VALUE_LENGTH.min),
    Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
  ),
})

export const SafeEntriesValuesPayload = Schema.Struct({
  names: Schema.Array(SafeEntryName),
})

export const SafeEntryListItem = Schema.Struct({
  createdAt: Schema.Date,
  name: Schema.String,
})

export const SafeEntryValue = Schema.Struct({
  name: Schema.String,
  value: Schema.String,
})

export const SafeStorageRpcs = RpcGroup.make(
  Rpc.make('ListSafeEntries', {
    success: Schema.mutable(Schema.Array(SafeEntryListItem)),
  }).middleware(Auth),
  Rpc.make('RemoveSafeEntry', {
    payload: SafeEntriesRemovePayload,
  }).middleware(Auth),
  Rpc.make('SetSafeEntry', {
    payload: SafeEntriesSetPayload,
  }).middleware(Auth),
  Rpc.make('GetSafeEntryValues', {
    payload: SafeEntriesValuesPayload,
    success: Schema.mutable(Schema.Array(SafeEntryValue)),
  }).middleware(Auth)
).middleware(RequestLog)
