import { SafeStorageRpcs } from '~/modules/safe-storage/rpcs'
import { RemoveSafeEntry } from '~/modules/safe-storage/rpcs/remove-safe-entry'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveSafeEntry.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* SafeStorageRpcs.accessHandler('RemoveSafeEntry')
    return yield* handler(input, legacyCall)
  })
