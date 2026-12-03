import { SafeStorageRpcs } from '~/modules/safe-storage/rpcs'
import { SetSafeEntry } from '~/modules/safe-storage/rpcs/set-safe-entry'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const set = orpc
  .use(authMiddleware)
  .input(SetSafeEntry.payloadSchema)
  .effect(function* setHandler({ input }) {
    const handler = yield* SafeStorageRpcs.accessHandler('SetSafeEntry')
    return yield* handler(input, legacyCall)
  })
