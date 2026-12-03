import {
  SafeEntriesSetPayload,
  SafeStorageRpcs,
} from '~/modules/safe-storage/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const set = orpc
  .use(authMiddleware)
  .input(SafeEntriesSetPayload)
  .effect(function* setHandler({ input }) {
    const handler = yield* SafeStorageRpcs.accessHandler('SetSafeEntry')
    return yield* handler(input, legacyCall)
  })
