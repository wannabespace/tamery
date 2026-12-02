import { safeEntries } from './routers/account/safe-entries'
import { SafeStorageRpcs } from './rpcs'

export const safeStorageHandlers = SafeStorageRpcs.toLayer({
  'account.safeEntries.list': safeEntries.list,
  'account.safeEntries.remove': safeEntries.remove,
  'account.safeEntries.set': safeEntries.set,
  'account.safeEntries.values': safeEntries.values,
})
