import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { GetSafeEntryValues } from './get-safe-entry-values'
import { ListSafeEntries } from './list-safe-entries'
import { RemoveSafeEntry } from './remove-safe-entry'
import { SetSafeEntry } from './set-safe-entry'

export const SafeStorageRpcs = RpcGroup.make(
  ListSafeEntries,
  RemoveSafeEntry,
  SetSafeEntry,
  GetSafeEntryValues
).middleware(RequestLog)
