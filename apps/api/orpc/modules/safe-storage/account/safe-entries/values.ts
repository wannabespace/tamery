import { SafeStorageRpcs } from '~/modules/safe-storage/rpcs'
import { GetSafeEntryValues } from '~/modules/safe-storage/rpcs/get-safe-entry-values'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const values = orpc
  .use(authMiddleware)
  .input(GetSafeEntryValues.payloadSchema)
  .effect(function* valuesHandler({ input }) {
    const handler = yield* SafeStorageRpcs.accessHandler('GetSafeEntryValues')
    return yield* handler(input, legacyCall)
  })
