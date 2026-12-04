import { AccountRpcs } from '~/modules/account/rpcs'
import { HasPasskey } from '~/modules/account/rpcs/has-passkey'
import { legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const hasPasskey = orpc
  .use(rateLimitMiddleware(HasPasskey))
  .input(HasPasskey.payloadSchema)
  .effect(function* hasPasskeyHandler({ input }) {
    const handler = yield* AccountRpcs.accessHandler('HasPasskey')
    return yield* handler(input, legacyCall)
  })
