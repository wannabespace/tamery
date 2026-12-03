import { ContactSupport, ContactRpcs } from '~/modules/contact/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const contact = orpc
  .use(authMiddleware)
  .input(ContactSupport.payloadSchema)
  .effect(function* contactHandler({ input }) {
    const handler = yield* ContactRpcs.accessHandler('ContactSupport')
    return yield* handler(input, legacyCall)
  })
