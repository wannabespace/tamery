import { SaveShare, SharesRpcs } from '~/modules/shares/rpcs'
import { legacyCall, orpc, permissionsMiddleware } from '~/orpc'

export const save = orpc
  .use(permissionsMiddleware)
  .input(SaveShare.payloadSchema)
  .effect(function* saveHandler({ input }) {
    const handler = yield* SharesRpcs.accessHandler('SaveShare')
    return yield* handler(input, legacyCall)
  })
