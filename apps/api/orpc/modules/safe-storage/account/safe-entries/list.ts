import { SafeStorageRpcs } from '~/modules/safe-storage/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* SafeStorageRpcs.accessHandler('ListSafeEntries')
  return yield* handler(undefined, legacyCall)
})
