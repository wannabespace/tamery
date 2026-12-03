import {
  SafeEntriesRemovePayload,
  SafeStorageRpcs,
} from '~/modules/safe-storage/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(SafeEntriesRemovePayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* SafeStorageRpcs.accessHandler('RemoveSafeEntry')
    return yield* handler(input, legacyCall)
  })
