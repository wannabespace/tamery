import { AccountRpcs } from '~/modules/account/rpcs'
import { legacyCall, logMiddleware, orpc } from '~/orpc'

export const userCount = orpc
  .use(logMiddleware)
  .effect(function* userCountHandler() {
    const handler = yield* AccountRpcs.accessHandler('GetUserCount')
    return yield* handler(undefined, legacyCall)
  })
