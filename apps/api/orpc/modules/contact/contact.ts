import { ContactRpcs } from '~/modules/contact/rpcs'
import { ContactSupport } from '~/modules/contact/rpcs/contact-support'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const contact = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(ContactSupport))
  .input(ContactSupport.payloadSchema)
  .effect(function* contactHandler({ input }) {
    const handler = yield* ContactRpcs.accessHandler('ContactSupport')
    return yield* handler(input, legacyCall)
  })
