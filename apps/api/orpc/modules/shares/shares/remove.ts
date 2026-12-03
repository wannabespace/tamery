import { SharesRpcs } from '~/modules/shares/rpcs'
import { RemoveShare } from '~/modules/shares/rpcs/remove-share'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveShare.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* SharesRpcs.accessHandler('RemoveShare')
    return yield* handler(input, legacyCall)
  })
