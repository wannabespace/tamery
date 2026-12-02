import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { SAFE_ENTRY_NAME, SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'

import { Auth, RequestLog } from '../../rpc/middleware'
import type { safeEntries } from './routers/account/safe-entries'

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

export const SafeStorageRpcs = RpcGroup.make(
  Rpc.make('account.safeEntries.list', {
    success: Output<Handled<typeof safeEntries.list>>(),
  }).middleware(Auth),
  Rpc.make('account.safeEntries.remove', {
    payload: SafeEntriesRemovePayload,
    success: Output<Handled<typeof safeEntries.remove>>(),
  }).middleware(Auth),
  Rpc.make('account.safeEntries.set', {
    payload: SafeEntriesSetPayload,
    success: Output<Handled<typeof safeEntries.set>>(),
  }).middleware(Auth),
  Rpc.make('account.safeEntries.values', {
    payload: SafeEntriesValuesPayload,
    success: Output<Handled<typeof safeEntries.values>>(),
  }).middleware(Auth)
).middleware(RequestLog)
